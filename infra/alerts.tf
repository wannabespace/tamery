resource "google_monitoring_notification_channel" "email" {
  display_name = "Tamery alerts"
  type         = "email"
  labels       = { email_address = var.alerts_email }
}

# Reads of secrets and uses of the key are not logged without this, and the first two alerts below watch those logs.
resource "google_project_iam_audit_config" "data_reads" {
  for_each = toset(["cloudkms.googleapis.com", "secretmanager.googleapis.com"])

  project = local.project
  service = each.value

  audit_log_config {
    log_type = "DATA_READ"
  }
}

locals {
  admin_activity = "logName:\"cloudaudit.googleapis.com%2Factivity\""

  # Fires on the owner too, on purpose: a stolen owner login is the case that matters most.
  audit_alerts = {
    "Secret read by something other than a service" = "protoPayload.serviceName=\"secretmanager.googleapis.com\" protoPayload.methodName=~\"AccessSecretVersion\" NOT protoPayload.authenticationInfo.principalEmail=~\"^tamery-(api|proxy|jobs)@\""
    "Encryption key used directly"                  = "protoPayload.serviceName=\"cloudkms.googleapis.com\" protoPayload.methodName=~\"Decrypt|Encrypt\" NOT protoPayload.authenticationInfo.principalEmail=~\"@gcp-sa-secretmanager\\.\""
    "Secret or encryption key changed"              = "${local.admin_activity} (protoPayload.serviceName=\"secretmanager.googleapis.com\" OR protoPayload.serviceName=\"cloudkms.googleapis.com\") protoPayload.methodName=~\"AddSecretVersion|Destroy|Disable|Delete|UpdateCryptoKey\""
    "Access rights changed"                         = "${local.admin_activity} protoPayload.methodName=~\"(?i)setIamPolicy|CreateServiceAccount|WorkloadIdentity\""
    "Deploy outside the Deploy workflow"            = "${local.admin_activity} protoPayload.serviceName=\"run.googleapis.com\" protoPayload.methodName=~\"(Service|Job)$\" NOT protoPayload.authenticationInfo.principalEmail=~\"^tamery-(deploy|scheduler)@\""
    "Network or load balancer changed"              = "${local.admin_activity} protoPayload.methodName=~\"(?i)compute\\.(firewalls|networks|subnetworks|routes|addresses|globalAddresses|forwardingRules|globalForwardingRules|targetHttpsProxies|urlMaps|backendServices)\\.|ServerTlsPolicies\" NOT protoPayload.authenticationInfo.principalEmail=~\"@serverless-robot-prod\\.iam\\.gserviceaccount\\.com$\""
    "Database or Redis changed or exported"         = "${local.admin_activity} (protoPayload.serviceName=\"sqladmin.googleapis.com\" OR protoPayload.serviceName=\"redis.googleapis.com\") NOT protoPayload.methodName=~\"(?i)\\.(get|list)\""
    "Logging, alerts or an API turned off"          = "${local.admin_activity} protoPayload.methodName=~\"(Delete|Update)(Sink|Exclusion|Bucket)|CreateExclusion|(AlertPolicyService|NotificationChannelService|UptimeCheckService)\\.(Delete|Update)|DisableService\""
  }

  run_requests = "metric.type=\"run.googleapis.com/request_count\" resource.type=\"cloud_run_revision\""
  # /rpc answers 200 even for a failed call, so its outcome is counted from the `rpc` log line's status.
  rpc_failures = "metric.type=\"logging.googleapis.com/user/${google_logging_metric.rpc_failures.name}\" resource.type=\"cloud_run_revision\""

  metric_alerts = {
    "Server errors"        = { filter = "${local.run_requests} metric.labels.response_code_class=\"5xx\"", aligner = "ALIGN_RATE", threshold = 0.1 }
    "Rate limit hammered"  = { filter = "${local.run_requests} metric.labels.response_code=\"429\"", aligner = "ALIGN_RATE", threshold = 0.5 }
    "Sign-in failures"     = { filter = "${local.run_requests} metric.labels.response_code=\"401\"", aligner = "ALIGN_RATE", threshold = 1 }
    "RPC server errors"    = { filter = "${local.rpc_failures} metric.labels.status=monitoring.regex.full_match(\"5..\")", aligner = "ALIGN_RATE", threshold = 0.1 }
    "RPC rate limited"     = { filter = "${local.rpc_failures} metric.labels.status=\"429\"", aligner = "ALIGN_RATE", threshold = 0.5 }
    "RPC sign-in failures" = { filter = "${local.rpc_failures} metric.labels.status=\"401\"", aligner = "ALIGN_RATE", threshold = 1 }
    "Too many instances"   = { filter = "metric.type=\"run.googleapis.com/container/instance_count\" resource.type=\"cloud_run_revision\" metric.labels.state=\"active\"", aligner = "ALIGN_MEAN", threshold = 4 }
    "Database CPU"         = { filter = "metric.type=\"cloudsql.googleapis.com/database/cpu/utilization\" resource.type=\"cloudsql_database\"", aligner = "ALIGN_MEAN", threshold = 0.8 }
    "Database memory"      = { filter = "metric.type=\"cloudsql.googleapis.com/database/memory/utilization\" resource.type=\"cloudsql_database\"", aligner = "ALIGN_MEAN", threshold = 0.9 }
    "Database disk"        = { filter = "metric.type=\"cloudsql.googleapis.com/database/disk/utilization\" resource.type=\"cloudsql_database\"", aligner = "ALIGN_MEAN", threshold = 0.8 }
    "Redis memory"         = { filter = "metric.type=\"redis.googleapis.com/stats/memory/usage_ratio\" resource.type=\"redis_instance\"", aligner = "ALIGN_MEAN", threshold = 0.8 }
  }

  # WARN(sync): jsonLogger writes ERROR through console.error; this filter reads run.googleapis.com/stderr (sanitize-log.ts).
  # WARN(engine): Cloud Run marks every stderr line ERROR, and logWarning uses stderr, so level matches only ERROR or FATAL.
  # WARN(engine): /rpc answers 200 for a failed call; the failure is the stderr rpc line. Status below 500 stays out.
  api_error_log = <<-EOT
    resource.type="cloud_run_revision"
    resource.labels.service_name="api"
    resource.labels.location="${local.region}"
    (
      (
        log_id("run.googleapis.com/requests")
        httpRequest.status>=500
        NOT httpRequest.requestUrl=~"/health/?(?:[?#]|$)"
      )
      OR
      (
        log_id("run.googleapis.com/stderr")
        severity>=ERROR
        NOT jsonPayload.path=~"^/health/?$"
        (
          (
            (jsonPayload.level="ERROR" OR jsonPayload.level="FATAL")
            (NOT jsonPayload.status:* OR jsonPayload.status>=500)
          )
          OR NOT jsonPayload.level:*
        )
      )
    )
  EOT

  # WARN(engine): Coarsen the 1m step only if a completion sample is still visible at the next step.
  job_last_completion_at = {
    for result in ["failed", "succeeded"] :
    result => format(
      "max by (project_id, job_name, location) (max_over_time((timestamp(run_googleapis_com:job_completed_execution_count{monitored_resource=\"cloud_run_job\",result=\"%s\"} > 0))[30d:1m]))",
      result,
    )
  }
}

moved {
  from = google_monitoring_alert_policy.audit["Deploy outside GitHub Actions"]
  to   = google_monitoring_alert_policy.audit["Deploy outside the Deploy workflow"]
}

moved {
  from = google_monitoring_alert_policy.metric["Job failed"]
  to   = google_monitoring_alert_policy.job_failed
}

resource "google_monitoring_alert_policy" "audit" {
  for_each = local.audit_alerts

  display_name          = each.key
  combiner              = "OR"
  notification_channels = [google_monitoring_notification_channel.email.id]

  conditions {
    display_name = each.key

    condition_matched_log {
      filter = each.value
      label_extractors = {
        who  = "EXTRACT(protoPayload.authenticationInfo.principalEmail)"
        what = "EXTRACT(protoPayload.methodName)"
        from = "EXTRACT(protoPayload.requestMetadata.callerIp)"
      }
    }
  }

  alert_strategy {
    auto_close = "1800s"

    notification_rate_limit {
      period = "300s"
    }
  }

  depends_on = [google_project_iam_audit_config.data_reads]
}

resource "google_logging_metric" "rpc_failures" {
  name   = "rpc_failures"
  filter = "resource.type=\"cloud_run_revision\" jsonPayload.message=\"rpc\" jsonPayload.status>=400"

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"

    labels {
      key        = "status"
      value_type = "STRING"
    }
  }

  label_extractors = {
    status = "EXTRACT(jsonPayload.status)"
  }
}

resource "google_monitoring_alert_policy" "metric" {
  for_each = local.metric_alerts

  display_name          = each.key
  combiner              = "OR"
  notification_channels = [google_monitoring_notification_channel.email.id]

  conditions {
    display_name = each.key

    condition_threshold {
      filter          = each.value.filter
      comparison      = "COMPARISON_GT"
      threshold_value = each.value.threshold
      duration        = "0s"

      aggregations {
        alignment_period   = "300s"
        per_series_aligner = each.value.aligner
      }
    }
  }
}

# WARN(engine): PromQL ignores auto_close; past 32d a 2h evaluation is rejected, and a failure older than 30d ages out.
resource "google_monitoring_alert_policy" "job_failed" {
  display_name          = "Job failed"
  combiner              = "OR"
  notification_channels = [google_monitoring_notification_channel.email.id]

  conditions {
    display_name = "Job failed"

    condition_prometheus_query_language {
      duration            = "0s"
      evaluation_interval = "7200s"
      query               = "(${local.job_last_completion_at.failed}) unless ((${local.job_last_completion_at.succeeded}) > (${local.job_last_completion_at.failed}))"
    }
  }

  documentation {
    mime_type = "text/markdown"
    content   = "The value is the Unix time of the job's latest failed execution. Only a later successful execution of that job, or the failure turning 30 days old, closes this incident. Closing it by hand reopens it with a new email within 2 hours; a snooze silences it for every job."
  }
}

# A check every few minutes keeps proxy's instance-billed instance up around the clock, so it never scales to zero.
resource "google_monitoring_uptime_check_config" "site" {
  for_each = { for service, host in local.hosts : service => host if service != "proxy" }

  display_name = each.value
  timeout      = "10s"
  period       = "300s"

  http_check {
    path         = each.key == "api" ? "/health" : "/"
    port         = 443
    use_ssl      = true
    validate_ssl = true
  }

  monitored_resource {
    type   = "uptime_url"
    labels = { project_id = local.project, host = each.value }
  }
}

resource "google_monitoring_alert_policy" "site_down" {
  display_name          = "Site down"
  combiner              = "OR"
  notification_channels = [google_monitoring_notification_channel.email.id]

  conditions {
    display_name = "Site down"

    condition_threshold {
      filter          = "metric.type=\"monitoring.googleapis.com/uptime_check/check_passed\" resource.type=\"uptime_url\""
      comparison      = "COMPARISON_GT"
      threshold_value = 1
      duration        = "300s"

      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = "REDUCE_COUNT_FALSE"
        group_by_fields      = ["metric.labels.check_id"]
      }
    }
  }
}

resource "google_monitoring_alert_policy" "api_error" {
  display_name          = "API error"
  combiner              = "OR"
  notification_channels = [google_monitoring_notification_channel.email.id]
  severity              = "ERROR"

  conditions {
    display_name = "API error"

    condition_matched_log {
      filter = local.api_error_log

      # WARN(engine): Each extracted combination is its own incident, 20 a day and 5 minutes apart. Never extract duration, userId, or trace.
      # WARN(security): An attachment link's signature sits in the query, so http_path keeps the path only.
      label_extractors = {
        message     = "EXTRACT(jsonPayload.message)"
        rpc         = "EXTRACT(jsonPayload.rpc)"
        path        = "EXTRACT(jsonPayload.path)"
        status      = "EXTRACT(jsonPayload.status)"
        error       = "EXTRACT(jsonPayload.error.message)"
        stack       = "EXTRACT(jsonPayload.error.stack)"
        cause       = "EXTRACT(jsonPayload.cause)"
        http_status = "EXTRACT(httpRequest.status)"
        http_path   = "REGEXP_EXTRACT(httpRequest.requestUrl, \"https?://[^/]+(/[^?#]*)\")"
        text        = "EXTRACT(textPayload)"
      }
    }
  }

  alert_strategy {
    auto_close = "1800s"

    notification_rate_limit {
      period = "300s"
    }
  }

  documentation {
    mime_type = "text/markdown"
    subject   = "API error: $${log.extracted_label.message} $${log.extracted_label.rpc}$${log.extracted_label.path}$${log.extracted_label.http_path} $${log.extracted_label.status}$${log.extracted_label.http_status}"
    content   = <<-EOT
      **api** logged an error, or Cloud Run recorded an HTTP 5xx. The same incident is emailed at most every 5 minutes and closes after 30 minutes with no further match. A different message or stack is another incident; this policy opens at most 20 a day, and Server errors and RPC server errors keep counting the rate after that.

      - Message: $${log.extracted_label.message}
      - RPC: $${log.extracted_label.rpc}
      - Path: $${log.extracted_label.path}
      - Status: $${log.extracted_label.status}
      - Error: $${log.extracted_label.error}
      - Stack: $${log.extracted_label.stack}
      - Cause: $${log.extracted_label.cause}
      - HTTP: $${log.extracted_label.http_status} $${log.extracted_label.http_path}
      - Text: $${log.extracted_label.text}

      A blank field is not on this log line. `/rpc` returns HTTP 200 when the procedure fails; the failure is the `rpc` line (`status`, `error`, `stack`). A line with only an HTTP status is Cloud Run (timeout, no instance, dropped connection). `background work failed` records an error type, not the underlying text. Values over 1024 characters are cut off; the log link has the rest.

      1. Open the log link and follow `logging.googleapis.com/trace`.
      2. For a bad deploy, roll the `api` revision back. If the text names the database or Redis, check those and Site down.
      3. 401s, 429s, and `/health` requests are not this alert. A database error found while checking `/health` still matches.
    EOT
  }
}
