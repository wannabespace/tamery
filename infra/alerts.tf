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

  api_scope = "resource.type=\"cloud_run_revision\" resource.labels.service_name=\"api\" resource.labels.location=\"${local.region}\""

  api_errors = {
    "API request failed in Cloud Run" = {
      # WARN(engine): Cloud Run sets textPayload on a request log only for a response it made itself; the app's own 5xx are emailed by apps/api/index.ts.
      filter = "${local.api_scope} log_id(\"run.googleapis.com/requests\") httpRequest.status>=500 textPayload:* NOT httpRequest.requestUrl=~\"^https?://[^/?#]+/health/?(?:[?#]|$)\""
      # WARN(security): Only Cloud Run's own reason: stderr text skips sanitizeLogData, so it is never extracted (security.md).
      labels = {
        status = "EXTRACT(httpRequest.status)"
        reason = "REGEXP_EXTRACT(textPayload, \"^([^.]+)\")"
      }
      subject = "API request failed in Cloud Run: $${log.extracted_label.status} $${log.extracted_label.reason}"
      content = <<-EOT
        Cloud Run answered an **api** request with $${log.extracted_label.status} itself: $${log.extracted_label.reason}. This is a timeout, no available instance, a crashed instance or billing, not an error the app returned; the app emails those itself.

        1. Open the log link for the path and revision.
        2. A timeout points at a slow procedure or a stuck database; no instance or a crash, at the revision's memory and instance limits; billing, at the billing account.
        3. For a bad deploy, roll the `api` revision back.
      EOT
    }
    "API error logged" = {
      # WARN(sync): Only request and rpc lines carry status, and the app emails them (index.ts, middleware-live.ts); a message= test drops array messages.
      filter  = "${local.api_scope} log_id(\"run.googleapis.com/stderr\") (jsonPayload.level=\"ERROR\" OR jsonPayload.level=\"FATAL\") NOT jsonPayload.status:* NOT jsonPayload.logger=\"better-auth\""
      labels  = {}
      subject = "API error logged"
      content = <<-EOT
        **api** logged an ERROR or FATAL line other than a failed request or RPC call, which the app emails itself: background work, a failed alert email, the publisher, billing.

        The error text stays in the log; open the log link. All such lines share one incident, so a new kind of error during an open incident is in the same log query.

        1. Find the line and follow `logging.googleapis.com/trace` when it has one.
        2. For a bad deploy, roll the `api` revision back.
      EOT
    }
  }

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
  for_each = local.api_errors

  display_name          = each.key
  combiner              = "OR"
  notification_channels = [google_monitoring_notification_channel.email.id]

  conditions {
    display_name = each.key

    condition_matched_log {
      filter           = each.value.filter
      label_extractors = each.value.labels
    }
  }

  # WARN(engine): A log-based policy opens at most 20 incidents and sends 20 notifications a day; an hourly repeat keeps one long failure from using them up.
  alert_strategy {
    auto_close = "1800s"

    notification_rate_limit {
      period = "3600s"
    }
  }

  documentation {
    mime_type = "text/markdown"
    subject   = each.value.subject
    content   = each.value.content
  }
}
