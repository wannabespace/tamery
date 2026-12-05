export const LEGACY_ANSWERS: Record<string, Record<string, string>> = {
  'account.aiProviders.add': {
    payload: '{"key":"sm蜀","kind":"openrouter"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '400 · BAD_REQUEST ": expected object | { readonly \\"kind\\": \\"endpoint\\", ... } | { readonly \\"kind\\": \\"agent\\", ... }"',
    emptyPayload: '400 · BAD_REQUEST "key: missing key, kind: missing key"',
    paid: '200 · answer · handled AddAiProvider {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled AddAiProvider {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "key: missing key, kind: missing key"',
    spent:
      '200 · answer · handled AddAiProvider {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "key: missing key, kind: missing key"',
    rateLimited:
      '200 · answer · handled AddAiProvider {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "key: missing key, kind: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled AddAiProvider {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled AddAiProvider {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled AddAiProvider {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled AddAiProvider {"payer":null,"user":"user-paid"}',
  },
  'account.aiProviders.list': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · answer · handled ListAiProviders {"aiProviders":null,"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · answer · handled ListAiProviders {"aiProviders":null,"payer":null,"user":"user-paid"}',
    paid: '200 · answer · handled ListAiProviders {"aiProviders":null,"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled ListAiProviders {"aiProviders":null,"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · answer · handled ListAiProviders {"aiProviders":null,"payer":null,"user":"user-free"}',
    spent:
      '200 · answer · handled ListAiProviders {"aiProviders":null,"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · answer · handled ListAiProviders {"aiProviders":null,"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · answer · handled ListAiProviders {"aiProviders":null,"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · answer · handled ListAiProviders {"aiProviders":null,"payer":null,"user":"user-paid"}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ListAiProviders {"aiProviders":null,"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListAiProviders {"aiProviders":null,"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListAiProviders {"aiProviders":null,"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled ListAiProviders {"aiProviders":null,"payer":null,"user":"user-paid"}',
  },
  'account.aiProviders.recordAgentFailure': {
    payload:
      '{"id":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C","startedAt":6.5634587383668035e-84,"status":"unavailable"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "id: missing key, startedAt: missing key, status: missing key"',
    paid: '200 · answer · handled RecordAgentFailure {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RecordAgentFailure {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, startedAt: missing key, status: missing key"',
    spent:
      '200 · answer · handled RecordAgentFailure {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, startedAt: missing key, status: missing key"',
    rateLimited:
      '200 · answer · handled RecordAgentFailure {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, startedAt: missing key, status: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RecordAgentFailure {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RecordAgentFailure {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RecordAgentFailure {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RecordAgentFailure {"payer":null,"user":"user-paid"}',
  },
  'account.aiProviders.remove': {
    payload: '{"id":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled RemoveAiProvider {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RemoveAiProvider {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled RemoveAiProvider {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled RemoveAiProvider {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RemoveAiProvider {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RemoveAiProvider {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RemoveAiProvider {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RemoveAiProvider {"payer":null,"user":"user-paid"}',
  },
  'account.aiProviders.reorder': {
    payload:
      '{"ids":["80ddeC3D-C10f-7314-BFAa-738FC7cE24CF","aAd4398B-Eea2-751F-93F5-8cEdffBf96BF","37Ff6AAc-a0ac-7DAe-BBc8-Dc42964cc9e4"]}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "ids: missing key"',
    paid: '200 · answer · handled ReorderAiProviders {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled ReorderAiProviders {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "ids: missing key"',
    spent:
      '200 · answer · handled ReorderAiProviders {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "ids: missing key"',
    rateLimited:
      '200 · answer · handled ReorderAiProviders {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "ids: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ReorderAiProviders {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ReorderAiProviders {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled ReorderAiProviders {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled ReorderAiProviders {"payer":null,"user":"user-paid"}',
  },
  'account.aiProviders.setEnabled': {
    payload: '{"enabled":false,"id":"7caB0952-Ff63-7ed6-bcFc-FFdb1Fef7E1e"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "enabled: missing key, id: missing key"',
    paid: '200 · answer · handled SetAiProviderEnabled {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SetAiProviderEnabled {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "enabled: missing key, id: missing key"',
    spent:
      '200 · answer · handled SetAiProviderEnabled {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "enabled: missing key, id: missing key"',
    rateLimited:
      '200 · answer · handled SetAiProviderEnabled {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "enabled: missing key, id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SetAiProviderEnabled {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SetAiProviderEnabled {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled SetAiProviderEnabled {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SetAiProviderEnabled {"payer":null,"user":"user-paid"}',
  },
  'account.aiUsage': {
    payload: '{}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '200 · answer · handled GetAiUsage {"payer":null,"user":"user-paid"}',
    paid: '200 · answer · handled GetAiUsage {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled GetAiUsage {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · answer · handled GetAiUsage {"payer":null,"user":"user-free"}',
    spent:
      '200 · answer · handled GetAiUsage {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · answer · handled GetAiUsage {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · answer · handled GetAiUsage {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · answer · handled GetAiUsage {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled GetAiUsage {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GetAiUsage {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled GetAiUsage {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled GetAiUsage {"payer":null,"user":"user-paid"}',
  },
  'account.challenge.device': {
    payload: '{"codeChallenge":"\\t"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "codeChallenge: missing key"',
    paid: '200 · answer · handled GetSignInDevice {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled GetSignInDevice {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "codeChallenge: missing key"',
    spent:
      '200 · answer · handled GetSignInDevice {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "codeChallenge: missing key"',
    rateLimited:
      '200 · answer · handled GetSignInDevice {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "codeChallenge: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled GetSignInDevice {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GetSignInDevice {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled GetSignInDevice {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled GetSignInDevice {"payer":null,"user":"user-paid"}',
  },
  'account.challenge.exchange': {
    payload:
      '{"codeChallenge":"E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM","verifier":"dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"}',
    signedOut:
      '200 · answer · handled ExchangeSignInChallenge {"payer":null,"user":null}',
    signedOutEmptyPayload:
      '400 · BAD_REQUEST "codeChallenge: missing key, verifier: missing key"',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "codeChallenge: missing key, verifier: missing key"',
    paid: '200 · answer · handled ExchangeSignInChallenge {"payer":null,"user":null}',
    free: '200 · answer · handled ExchangeSignInChallenge {"payer":null,"user":null}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "codeChallenge: missing key, verifier: missing key"',
    spent:
      '200 · answer · handled ExchangeSignInChallenge {"payer":null,"user":null}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "codeChallenge: missing key, verifier: missing key"',
    rateLimited:
      '200 · answer · handled ExchangeSignInChallenge {"payer":null,"user":null}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "codeChallenge: missing key, verifier: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ExchangeSignInChallenge {"payer":null,"user":null}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ExchangeSignInChallenge {"payer":null,"user":null}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ExchangeSignInChallenge {"payer":null,"user":null}',
    proxy:
      '200 · answer · handled ExchangeSignInChallenge {"payer":null,"user":null}',
  },
  'account.challenge.listen': {
    payload: '{"codeChallenge":"E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"}',
    signedOut:
      '200 · streamed answer, {"last":true} · handled ListenSignInChallenge {"payer":null,"user":null}',
    signedOutEmptyPayload: '400 · BAD_REQUEST "codeChallenge: missing key"',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "codeChallenge: missing key"',
    paid: '200 · streamed answer, {"last":true} · handled ListenSignInChallenge {"payer":null,"user":null}',
    free: '200 · streamed answer, {"last":true} · handled ListenSignInChallenge {"payer":null,"user":null}',
    freeEmptyPayload: '400 · BAD_REQUEST "codeChallenge: missing key"',
    spent:
      '200 · streamed answer, {"last":true} · handled ListenSignInChallenge {"payer":null,"user":null}',
    spentEmptyPayload: '400 · BAD_REQUEST "codeChallenge: missing key"',
    rateLimited:
      '200 · streamed answer, {"last":true} · handled ListenSignInChallenge {"payer":null,"user":null}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "codeChallenge: missing key"',
    declaredFailure:
      '200 · LOCKED "This table needs a password." · handled ListenSignInChallenge {"payer":null,"user":null}',
    defect:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled ListenSignInChallenge {"payer":null,"user":null}',
    authApiError:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled ListenSignInChallenge {"payer":null,"user":null}',
    proxy:
      '200 · streamed answer, {"last":true} · handled ListenSignInChallenge {"payer":null,"user":null}',
  },
  'account.challenge.publish': {
    payload: '{"codeChallenge":"\\t"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "codeChallenge: missing key"',
    paid: '200 · answer · handled PublishSignInChallenge {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled PublishSignInChallenge {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "codeChallenge: missing key"',
    spent:
      '200 · answer · handled PublishSignInChallenge {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "codeChallenge: missing key"',
    rateLimited:
      '200 · answer · handled PublishSignInChallenge {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "codeChallenge: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled PublishSignInChallenge {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled PublishSignInChallenge {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled PublishSignInChallenge {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled PublishSignInChallenge {"payer":null,"user":"user-paid"}',
  },
  'account.credits.get': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · answer · handled GetCredits {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · answer · handled GetCredits {"payer":null,"user":"user-paid"}',
    paid: '200 · answer · handled GetCredits {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled GetCredits {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · answer · handled GetCredits {"payer":null,"user":"user-free"}',
    spent:
      '200 · answer · handled GetCredits {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · answer · handled GetCredits {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · answer · handled GetCredits {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · answer · handled GetCredits {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled GetCredits {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GetCredits {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled GetCredits {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled GetCredits {"payer":null,"user":"user-paid"}',
  },
  'account.credits.setAutoTopUp': {
    payload: '{"enabled":true}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '200 · answer · handled SetAutoTopUp {"aiProviders":null,"payer":null,"user":"user-paid"}',
    paid: '200 · answer · handled SetAutoTopUp {"aiProviders":null,"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SetAutoTopUp {"aiProviders":null,"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · answer · handled SetAutoTopUp {"aiProviders":null,"payer":null,"user":"user-free"}',
    spent:
      '200 · answer · handled SetAutoTopUp {"aiProviders":null,"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · answer · handled SetAutoTopUp {"aiProviders":null,"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · answer · handled SetAutoTopUp {"aiProviders":null,"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · answer · handled SetAutoTopUp {"aiProviders":null,"payer":null,"user":"user-paid"}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SetAutoTopUp {"aiProviders":null,"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SetAutoTopUp {"aiProviders":null,"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SetAutoTopUp {"aiProviders":null,"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SetAutoTopUp {"aiProviders":null,"payer":null,"user":"user-paid"}',
  },
  'account.credits.topUp': {
    payload: '{"amount":424,"cancelUrl":"!","successUrl":"*"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "amount: missing key, cancelUrl: missing key, successUrl: missing key"',
    paid: '200 · answer · handled TopUpCredits {"aiProviders":null,"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled TopUpCredits {"aiProviders":null,"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "amount: missing key, cancelUrl: missing key, successUrl: missing key"',
    spent:
      '200 · answer · handled TopUpCredits {"aiProviders":null,"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "amount: missing key, cancelUrl: missing key, successUrl: missing key"',
    rateLimited:
      '200 · answer · handled TopUpCredits {"aiProviders":null,"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "amount: missing key, cancelUrl: missing key, successUrl: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled TopUpCredits {"aiProviders":null,"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled TopUpCredits {"aiProviders":null,"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled TopUpCredits {"aiProviders":null,"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled TopUpCredits {"aiProviders":null,"payer":null,"user":"user-paid"}',
  },
  'account.invoices': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · answer · handled ListInvoices {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · answer · handled ListInvoices {"payer":null,"user":"user-paid"}',
    paid: '200 · answer · handled ListInvoices {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled ListInvoices {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · answer · handled ListInvoices {"payer":null,"user":"user-free"}',
    spent:
      '200 · answer · handled ListInvoices {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · answer · handled ListInvoices {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · answer · handled ListInvoices {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · answer · handled ListInvoices {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ListInvoices {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListInvoices {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled ListInvoices {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled ListInvoices {"payer":null,"user":"user-paid"}',
  },
  'account.machine.attest': {
    payload:
      '{"nonce":"9f2c1e7a4b6d8e0f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f","origin":"https://bridge.tamery.app"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '400 · BAD_REQUEST ": expected object" · limit machine-attest:user-paid 30/1 minute',
    emptyPayload:
      '400 · BAD_REQUEST "nonce: missing key, origin: missing key" · limit machine-attest:user-paid 30/1 minute',
    paid: '200 · answer · handled AttestMachine {"payer":null,"user":"user-paid"} · limit machine-attest:user-paid 30/1 minute',
    free: '200 · answer · handled AttestMachine {"payer":null,"user":"user-free"} · limit machine-attest:user-free 30/1 minute',
    freeEmptyPayload:
      '400 · BAD_REQUEST "nonce: missing key, origin: missing key" · limit machine-attest:user-free 30/1 minute',
    spent:
      '200 · answer · handled AttestMachine {"payer":null,"user":"user-spent"} · limit machine-attest:user-spent 30/1 minute',
    spentEmptyPayload:
      '400 · BAD_REQUEST "nonce: missing key, origin: missing key" · limit machine-attest:user-spent 30/1 minute',
    rateLimited:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":30,"remaining":0,"reset":1796083230000} · limit machine-attest:user-paid 30/1 minute',
    rateLimitedEmptyPayload:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":30,"remaining":0,"reset":1796083230000} · limit machine-attest:user-paid 30/1 minute',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled AttestMachine {"payer":null,"user":"user-paid"} · limit machine-attest:user-paid 30/1 minute',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled AttestMachine {"payer":null,"user":"user-paid"} · limit machine-attest:user-paid 30/1 minute',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled AttestMachine {"payer":null,"user":"user-paid"} · limit machine-attest:user-paid 30/1 minute',
    proxy:
      '200 · answer · handled AttestMachine {"payer":null,"user":"user-paid"} · limit machine-attest:user-paid 30/1 minute',
  },
  'account.machine.verify': {
    payload:
      '{"nonce":"3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f9f2c1e7a4b6d8e0f","origin":"https://bridge.tamery.app"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "nonce: missing key, origin: missing key"',
    paid: '200 · answer · handled VerifyMachineAttestation {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled VerifyMachineAttestation {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "nonce: missing key, origin: missing key"',
    spent:
      '200 · answer · handled VerifyMachineAttestation {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "nonce: missing key, origin: missing key"',
    rateLimited:
      '200 · answer · handled VerifyMachineAttestation {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "nonce: missing key, origin: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled VerifyMachineAttestation {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled VerifyMachineAttestation {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled VerifyMachineAttestation {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled VerifyMachineAttestation {"payer":null,"user":"user-paid"}',
  },
  'account.mcpServers.add': {
    payload: '{"headers":[],"name":"6","url":"T"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '400 · BAD_REQUEST ": expected object" · limit mcp-servers-add:user-paid 30/1 hour',
    emptyPayload:
      '400 · BAD_REQUEST "headers: missing key, name: missing key, url: missing key" · limit mcp-servers-add:user-paid 30/1 hour',
    paid: '200 · answer · handled AddMcpServer {"payer":null,"user":"user-paid"} · limit mcp-servers-add:user-paid 30/1 hour',
    free: '200 · answer · handled AddMcpServer {"payer":null,"user":"user-free"} · limit mcp-servers-add:user-free 30/1 hour',
    freeEmptyPayload:
      '400 · BAD_REQUEST "headers: missing key, name: missing key, url: missing key" · limit mcp-servers-add:user-free 30/1 hour',
    spent:
      '200 · answer · handled AddMcpServer {"payer":null,"user":"user-spent"} · limit mcp-servers-add:user-spent 30/1 hour',
    spentEmptyPayload:
      '400 · BAD_REQUEST "headers: missing key, name: missing key, url: missing key" · limit mcp-servers-add:user-spent 30/1 hour',
    rateLimited:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":30,"remaining":0,"reset":1796083230000} · limit mcp-servers-add:user-paid 30/1 hour',
    rateLimitedEmptyPayload:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":30,"remaining":0,"reset":1796083230000} · limit mcp-servers-add:user-paid 30/1 hour',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled AddMcpServer {"payer":null,"user":"user-paid"} · limit mcp-servers-add:user-paid 30/1 hour',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled AddMcpServer {"payer":null,"user":"user-paid"} · limit mcp-servers-add:user-paid 30/1 hour',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled AddMcpServer {"payer":null,"user":"user-paid"} · limit mcp-servers-add:user-paid 30/1 hour',
    proxy:
      '200 · answer · handled AddMcpServer {"payer":null,"user":"user-paid"} · limit mcp-servers-add:user-paid 30/1 hour',
  },
  'account.mcpServers.connect': {
    payload: '{"id":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '400 · BAD_REQUEST ": expected object" · limit mcp-servers-connect:user-paid 60/1 hour',
    emptyPayload:
      '400 · BAD_REQUEST "id: missing key" · limit mcp-servers-connect:user-paid 60/1 hour',
    paid: '200 · answer · handled ConnectMcpServer {"payer":null,"user":"user-paid"} · limit mcp-servers-connect:user-paid 60/1 hour',
    free: '200 · answer · handled ConnectMcpServer {"payer":null,"user":"user-free"} · limit mcp-servers-connect:user-free 60/1 hour',
    freeEmptyPayload:
      '400 · BAD_REQUEST "id: missing key" · limit mcp-servers-connect:user-free 60/1 hour',
    spent:
      '200 · answer · handled ConnectMcpServer {"payer":null,"user":"user-spent"} · limit mcp-servers-connect:user-spent 60/1 hour',
    spentEmptyPayload:
      '400 · BAD_REQUEST "id: missing key" · limit mcp-servers-connect:user-spent 60/1 hour',
    rateLimited:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":60,"remaining":0,"reset":1796083230000} · limit mcp-servers-connect:user-paid 60/1 hour',
    rateLimitedEmptyPayload:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":60,"remaining":0,"reset":1796083230000} · limit mcp-servers-connect:user-paid 60/1 hour',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ConnectMcpServer {"payer":null,"user":"user-paid"} · limit mcp-servers-connect:user-paid 60/1 hour',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ConnectMcpServer {"payer":null,"user":"user-paid"} · limit mcp-servers-connect:user-paid 60/1 hour',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled ConnectMcpServer {"payer":null,"user":"user-paid"} · limit mcp-servers-connect:user-paid 60/1 hour',
    proxy:
      '200 · answer · handled ConnectMcpServer {"payer":null,"user":"user-paid"} · limit mcp-servers-connect:user-paid 60/1 hour',
  },
  'account.mcpServers.list': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · answer · handled ListMcpServers {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · answer · handled ListMcpServers {"payer":null,"user":"user-paid"}',
    paid: '200 · answer · handled ListMcpServers {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled ListMcpServers {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · answer · handled ListMcpServers {"payer":null,"user":"user-free"}',
    spent:
      '200 · answer · handled ListMcpServers {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · answer · handled ListMcpServers {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · answer · handled ListMcpServers {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · answer · handled ListMcpServers {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ListMcpServers {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListMcpServers {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled ListMcpServers {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled ListMcpServers {"payer":null,"user":"user-paid"}',
  },
  'account.mcpServers.remove': {
    payload: '{"id":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled RemoveMcpServer {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RemoveMcpServer {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled RemoveMcpServer {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled RemoveMcpServer {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RemoveMcpServer {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RemoveMcpServer {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RemoveMcpServer {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RemoveMcpServer {"payer":null,"user":"user-paid"}',
  },
  'account.mcpServers.setEnabled': {
    payload: '{"enabled":false,"id":"7caB0952-Ff63-7ed6-bcFc-FFdb1Fef7E1e"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "enabled: missing key, id: missing key"',
    paid: '200 · answer · handled SetMcpServerEnabled {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SetMcpServerEnabled {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "enabled: missing key, id: missing key"',
    spent:
      '200 · answer · handled SetMcpServerEnabled {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "enabled: missing key, id: missing key"',
    rateLimited:
      '200 · answer · handled SetMcpServerEnabled {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "enabled: missing key, id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SetMcpServerEnabled {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SetMcpServerEnabled {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled SetMcpServerEnabled {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SetMcpServerEnabled {"payer":null,"user":"user-paid"}',
  },
  'account.revokeSession': {
    payload: '{"id":"\\t"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled RevokeSession {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RevokeSession {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled RevokeSession {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled RevokeSession {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RevokeSession {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RevokeSession {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RevokeSession {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RevokeSession {"payer":null,"user":"user-paid"}',
  },
  'account.safeEntries.list': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · answer · handled ListSafeEntries {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · answer · handled ListSafeEntries {"payer":null,"user":"user-paid"}',
    paid: '200 · answer · handled ListSafeEntries {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled ListSafeEntries {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · answer · handled ListSafeEntries {"payer":null,"user":"user-free"}',
    spent:
      '200 · answer · handled ListSafeEntries {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · answer · handled ListSafeEntries {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · answer · handled ListSafeEntries {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · answer · handled ListSafeEntries {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ListSafeEntries {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListSafeEntries {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled ListSafeEntries {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled ListSafeEntries {"payer":null,"user":"user-paid"}',
  },
  'account.safeEntries.remove': {
    payload: '{"name":"7"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "name: missing key"',
    paid: '200 · answer · handled RemoveSafeEntry {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RemoveSafeEntry {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "name: missing key"',
    spent:
      '200 · answer · handled RemoveSafeEntry {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "name: missing key"',
    rateLimited:
      '200 · answer · handled RemoveSafeEntry {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "name: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RemoveSafeEntry {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RemoveSafeEntry {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RemoveSafeEntry {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RemoveSafeEntry {"payer":null,"user":"user-paid"}',
  },
  'account.safeEntries.set': {
    payload: '{"name":"-1","replace":true,"value":"toString"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "name: missing key, value: missing key"',
    paid: '200 · answer · handled SetSafeEntry {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SetSafeEntry {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "name: missing key, value: missing key"',
    spent:
      '200 · answer · handled SetSafeEntry {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "name: missing key, value: missing key"',
    rateLimited:
      '200 · answer · handled SetSafeEntry {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "name: missing key, value: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SetSafeEntry {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SetSafeEntry {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled SetSafeEntry {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SetSafeEntry {"payer":null,"user":"user-paid"}',
  },
  'account.safeEntries.values': {
    payload: '{"names":[]}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "names: missing key"',
    paid: '200 · answer · handled GetSafeEntryValues {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled GetSafeEntryValues {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "names: missing key"',
    spent:
      '200 · answer · handled GetSafeEntryValues {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "names: missing key"',
    rateLimited:
      '200 · answer · handled GetSafeEntryValues {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "names: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled GetSafeEntryValues {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GetSafeEntryValues {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled GetSafeEntryValues {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled GetSafeEntryValues {"payer":null,"user":"user-paid"}',
  },
  'account.sessions': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · answer · handled ListSessions {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · answer · handled ListSessions {"payer":null,"user":"user-paid"}',
    paid: '200 · answer · handled ListSessions {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled ListSessions {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · answer · handled ListSessions {"payer":null,"user":"user-free"}',
    spent:
      '200 · answer · handled ListSessions {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · answer · handled ListSessions {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · answer · handled ListSessions {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · answer · handled ListSessions {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ListSessions {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListSessions {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled ListSessions {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled ListSessions {"payer":null,"user":"user-paid"}',
  },
  'account.subscription.billingPortal': {
    payload: '{"changePlan":false,"returnUrl":"\\n"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "changePlan: missing key, returnUrl: missing key"',
    paid: '200 · answer · handled OpenBillingPortal {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled OpenBillingPortal {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "changePlan: missing key, returnUrl: missing key"',
    spent:
      '200 · answer · handled OpenBillingPortal {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "changePlan: missing key, returnUrl: missing key"',
    rateLimited:
      '200 · answer · handled OpenBillingPortal {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "changePlan: missing key, returnUrl: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled OpenBillingPortal {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled OpenBillingPortal {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled OpenBillingPortal {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled OpenBillingPortal {"payer":null,"user":"user-paid"}',
  },
  'account.subscription.list': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · answer · handled ListSubscriptions {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · answer · handled ListSubscriptions {"payer":null,"user":"user-paid"}',
    paid: '200 · answer · handled ListSubscriptions {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled ListSubscriptions {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · answer · handled ListSubscriptions {"payer":null,"user":"user-free"}',
    spent:
      '200 · answer · handled ListSubscriptions {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · answer · handled ListSubscriptions {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · answer · handled ListSubscriptions {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · answer · handled ListSubscriptions {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ListSubscriptions {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListSubscriptions {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled ListSubscriptions {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled ListSubscriptions {"payer":null,"user":"user-paid"}',
  },
  'account.subscription.seats.add': {
    payload: '{"email":"b@n.au"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "email: missing key"',
    paid: '200 · answer · handled AddSeat {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled AddSeat {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "email: missing key"',
    spent: '200 · answer · handled AddSeat {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "email: missing key"',
    rateLimited:
      '200 · answer · handled AddSeat {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "email: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled AddSeat {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled AddSeat {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled AddSeat {"payer":null,"user":"user-paid"}',
    proxy: '200 · answer · handled AddSeat {"payer":null,"user":"user-paid"}',
  },
  'account.subscription.seats.list': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · answer · handled ListSeats {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · answer · handled ListSeats {"payer":null,"user":"user-paid"}',
    paid: '200 · answer · handled ListSeats {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled ListSeats {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · answer · handled ListSeats {"payer":null,"user":"user-free"}',
    spent:
      '200 · answer · handled ListSeats {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · answer · handled ListSeats {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · answer · handled ListSeats {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · answer · handled ListSeats {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ListSeats {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListSeats {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled ListSeats {"payer":null,"user":"user-paid"}',
    proxy: '200 · answer · handled ListSeats {"payer":null,"user":"user-paid"}',
  },
  'account.subscription.seats.remove': {
    payload: '{"id":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled RemoveSeat {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RemoveSeat {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled RemoveSeat {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled RemoveSeat {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RemoveSeat {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RemoveSeat {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RemoveSeat {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RemoveSeat {"payer":null,"user":"user-paid"}',
  },
  'account.subscription.upgrade': {
    payload:
      '{"cancelUrl":"\\t","isYearly":false,"plan":"pro","successUrl":"uSt"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "cancelUrl: missing key, isYearly: missing key, plan: missing key, successUrl: missing key"',
    paid: '200 · answer · handled UpgradeSubscription {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled UpgradeSubscription {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "cancelUrl: missing key, isYearly: missing key, plan: missing key, successUrl: missing key"',
    spent:
      '200 · answer · handled UpgradeSubscription {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "cancelUrl: missing key, isYearly: missing key, plan: missing key, successUrl: missing key"',
    rateLimited:
      '200 · answer · handled UpgradeSubscription {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "cancelUrl: missing key, isYearly: missing key, plan: missing key, successUrl: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled UpgradeSubscription {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled UpgradeSubscription {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled UpgradeSubscription {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled UpgradeSubscription {"payer":null,"user":"user-paid"}',
  },
  'ai.abortStream': {
    payload: '{"chatId":"019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    paid: '200 · answer · handled AbortChatStream {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled AbortChatStream {"aiProviders":[],"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    spent:
      '200 · answer · handled AbortChatStream {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    rateLimited:
      '200 · answer · handled AbortChatStream {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled AbortChatStream {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled AbortChatStream {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled AbortChatStream {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled AbortChatStream {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
  },
  'ai.attachStream': {
    payload: '{"chatId":"019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    paid: '200 · streamed answer, {"last":true} · handled AttachChatStream {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    free: '403 · FORBIDDEN "To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI."',
    freeEmptyPayload:
      '403 · FORBIDDEN "To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI."',
    spent:
      '200 · streamed answer, {"last":true} · handled AttachChatStream {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    rateLimited:
      '200 · streamed answer, {"last":true} · handled AttachChatStream {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    declaredFailure:
      '200 · LOCKED "This table needs a password." · handled AttachChatStream {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    defect:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled AttachChatStream {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    authApiError:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled AttachChatStream {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    proxy:
      '200 · streamed answer, {"last":true} · handled AttachChatStream {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
  },
  'ai.attachment': {
    payload:
      '{"chatId":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C","id":"FaAd4398-BEea-7251-a73F-58cEdffBf96B"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "chatId: missing key, id: missing key"',
    paid: '200 · {"blob":"hi","type":"text/plain;charset=utf-8"} · handled GetChatAttachment {"payer":null,"user":"user-paid"}',
    free: '200 · {"blob":"hi","type":"text/plain;charset=utf-8"} · handled GetChatAttachment {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, id: missing key"',
    spent:
      '200 · {"blob":"hi","type":"text/plain;charset=utf-8"} · handled GetChatAttachment {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, id: missing key"',
    rateLimited:
      '200 · {"blob":"hi","type":"text/plain;charset=utf-8"} · handled GetChatAttachment {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled GetChatAttachment {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GetChatAttachment {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled GetChatAttachment {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · {"blob":"hi","type":"text/plain;charset=utf-8"} · handled GetChatAttachment {"payer":null,"user":"user-paid"}',
  },
  'ai.callMcpTool': {
    payload:
      '{"chatId":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C","toolCallId":""}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, toolCallId: missing key"',
    paid: '200 · answer · handled CallMcpTool {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    free: '403 · FORBIDDEN "To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI."',
    freeEmptyPayload:
      '403 · FORBIDDEN "To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI."',
    spent:
      '200 · answer · handled CallMcpTool {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, toolCallId: missing key"',
    rateLimited:
      '200 · answer · handled CallMcpTool {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, toolCallId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled CallMcpTool {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled CallMcpTool {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled CallMcpTool {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled CallMcpTool {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
  },
  'ai.chatCost': {
    payload: '{"chatId":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    paid: '200 · answer · handled GetChatCost {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled GetChatCost {"aiProviders":[],"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    spent:
      '200 · answer · handled GetChatCost {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    rateLimited:
      '200 · answer · handled GetChatCost {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled GetChatCost {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GetChatCost {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GetChatCost {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled GetChatCost {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
  },
  'ai.chatRunning': {
    payload: '{"chatId":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    paid: '200 · answer · handled IsChatRunning {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled IsChatRunning {"aiProviders":[],"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    spent:
      '200 · answer · handled IsChatRunning {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    rateLimited:
      '200 · answer · handled IsChatRunning {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled IsChatRunning {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled IsChatRunning {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled IsChatRunning {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled IsChatRunning {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
  },
  'ai.claimToolCall': {
    payload:
      '{"byUser":false,"chatId":"7caB0952-Ff63-7ed6-bcFc-FFdb1Fef7E1e","toolCallId":"O","toolName":"😀","windowId":"ccABbDCB-1035-71e1-90a7-353Bb1F986F8"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "byUser: missing key, chatId: missing key, toolCallId: missing key, toolName: missing key, windowId: missing key"',
    paid: '200 · answer · handled ClaimToolCall {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled ClaimToolCall {"aiProviders":[],"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "byUser: missing key, chatId: missing key, toolCallId: missing key, toolName: missing key, windowId: missing key"',
    spent:
      '200 · answer · handled ClaimToolCall {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "byUser: missing key, chatId: missing key, toolCallId: missing key, toolName: missing key, windowId: missing key"',
    rateLimited:
      '200 · answer · handled ClaimToolCall {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "byUser: missing key, chatId: missing key, toolCallId: missing key, toolName: missing key, windowId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ClaimToolCall {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ClaimToolCall {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ClaimToolCall {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled ClaimToolCall {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
  },
  'ai.compact': {
    payload: '{"chatId":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    paid: '200 · answer · handled CompactChat {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    free: '403 · FORBIDDEN "To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI."',
    freeEmptyPayload:
      '403 · FORBIDDEN "To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI."',
    spent:
      '429 · AI_BUDGET_SPENT defined "You\'ve used this month\'s included AI budget and your credits. Add credits or turn on auto top-up to keep going."',
    spentEmptyPayload:
      '429 · AI_BUDGET_SPENT defined "You\'ve used this month\'s included AI budget and your credits. Add credits or turn on auto top-up to keep going."',
    rateLimited:
      '200 · answer · handled CompactChat {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "chatId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled CompactChat {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled CompactChat {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled CompactChat {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    proxy:
      '200 · answer · handled CompactChat {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
  },
  'ai.completeQuery': {
    payload:
      '{"context":"public.users(id uuid, email text, created_at timestamptz)","prefix":"select email from users where ","suffix":"","type":"postgres"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '400 · BAD_REQUEST ": expected object" · limit ai-complete-query:user-paid 1200/1 hour',
    emptyPayload:
      '400 · BAD_REQUEST "context: missing key, prefix: missing key, suffix: missing key, type: missing key" · limit ai-complete-query:user-paid 1200/1 hour',
    paid: '200 · answer · handled CompleteQuery {"aiProviders":null,"payer":null,"user":"user-paid"} · limit ai-complete-query:user-paid 1200/1 hour',
    free: '200 · answer · handled CompleteQuery {"aiProviders":null,"payer":null,"user":"user-free"} · limit ai-complete-query:user-free 1200/1 hour',
    freeEmptyPayload:
      '400 · BAD_REQUEST "context: missing key, prefix: missing key, suffix: missing key, type: missing key" · limit ai-complete-query:user-free 1200/1 hour',
    spent:
      '200 · answer · handled CompleteQuery {"aiProviders":null,"payer":null,"user":"user-spent"} · limit ai-complete-query:user-spent 1200/1 hour',
    spentEmptyPayload:
      '400 · BAD_REQUEST "context: missing key, prefix: missing key, suffix: missing key, type: missing key" · limit ai-complete-query:user-spent 1200/1 hour',
    rateLimited:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":1200,"remaining":0,"reset":1796083230000} · limit ai-complete-query:user-paid 1200/1 hour',
    rateLimitedEmptyPayload:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":1200,"remaining":0,"reset":1796083230000} · limit ai-complete-query:user-paid 1200/1 hour',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled CompleteQuery {"aiProviders":null,"payer":null,"user":"user-paid"} · limit ai-complete-query:user-paid 1200/1 hour',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled CompleteQuery {"aiProviders":null,"payer":null,"user":"user-paid"} · limit ai-complete-query:user-paid 1200/1 hour',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled CompleteQuery {"aiProviders":null,"payer":null,"user":"user-paid"} · limit ai-complete-query:user-paid 1200/1 hour',
    proxy:
      '200 · answer · handled CompleteQuery {"aiProviders":null,"payer":null,"user":"user-paid"} · limit ai-complete-query:user-paid 1200/1 hour',
  },
  'ai.diagnoseConnection': {
    payload:
      '{"error":"connect ECONNREFUSED <ip>:5432","hostKind":"Local","options":"sslmode=require","passwordSet":true,"port":"5432","sshEnabled":false,"type":"postgres","userSet":true}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '400 · BAD_REQUEST ": expected object" · limit ai-diagnose-connection:user-paid 30/1 hour',
    emptyPayload:
      '400 · BAD_REQUEST "error: missing key, hostKind: missing key, options: missing key, passwordSet: missing key, port: missing key, sshEnabled: missing key, type: missing key, userSet: missing key" · limit ai-diagnose-connection:user-paid 30/1 hour',
    paid: '200 · answer · handled DiagnoseConnection {"payer":null,"user":"user-paid"} · limit ai-diagnose-connection:user-paid 30/1 hour',
    free: '200 · answer · handled DiagnoseConnection {"payer":null,"user":"user-free"} · limit ai-diagnose-connection:user-free 30/1 hour',
    freeEmptyPayload:
      '400 · BAD_REQUEST "error: missing key, hostKind: missing key, options: missing key, passwordSet: missing key, port: missing key, sshEnabled: missing key, type: missing key, userSet: missing key" · limit ai-diagnose-connection:user-free 30/1 hour',
    spent:
      '200 · answer · handled DiagnoseConnection {"payer":null,"user":"user-spent"} · limit ai-diagnose-connection:user-spent 30/1 hour',
    spentEmptyPayload:
      '400 · BAD_REQUEST "error: missing key, hostKind: missing key, options: missing key, passwordSet: missing key, port: missing key, sshEnabled: missing key, type: missing key, userSet: missing key" · limit ai-diagnose-connection:user-spent 30/1 hour',
    rateLimited:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":30,"remaining":0,"reset":1796083230000} · limit ai-diagnose-connection:user-paid 30/1 hour',
    rateLimitedEmptyPayload:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":30,"remaining":0,"reset":1796083230000} · limit ai-diagnose-connection:user-paid 30/1 hour',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled DiagnoseConnection {"payer":null,"user":"user-paid"} · limit ai-diagnose-connection:user-paid 30/1 hour',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled DiagnoseConnection {"payer":null,"user":"user-paid"} · limit ai-diagnose-connection:user-paid 30/1 hour',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled DiagnoseConnection {"payer":null,"user":"user-paid"} · limit ai-diagnose-connection:user-paid 30/1 hour',
    proxy:
      '200 · answer · handled DiagnoseConnection {"payer":null,"user":"user-paid"} · limit ai-diagnose-connection:user-paid 30/1 hour',
  },
  'ai.filters': {
    payload:
      '{"context":"Columns: id (uuid), email (text), status (text)\\nEnums: {}","prompt":"active users"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '400 · BAD_REQUEST ": expected object" · limit ai-filters:user-paid 100/1 hour',
    emptyPayload:
      '400 · BAD_REQUEST "context: missing key, prompt: missing key" · limit ai-filters:user-paid 100/1 hour',
    paid: '200 · answer · handled GenerateFilters {"aiProviders":null,"payer":null,"user":"user-paid"} · limit ai-filters:user-paid 100/1 hour',
    free: '200 · answer · handled GenerateFilters {"aiProviders":null,"payer":null,"user":"user-free"} · limit ai-filters:user-free 100/1 hour',
    freeEmptyPayload:
      '400 · BAD_REQUEST "context: missing key, prompt: missing key" · limit ai-filters:user-free 100/1 hour',
    spent:
      '200 · answer · handled GenerateFilters {"aiProviders":null,"payer":null,"user":"user-spent"} · limit ai-filters:user-spent 100/1 hour',
    spentEmptyPayload:
      '400 · BAD_REQUEST "context: missing key, prompt: missing key" · limit ai-filters:user-spent 100/1 hour',
    rateLimited:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":100,"remaining":0,"reset":1796083230000} · limit ai-filters:user-paid 100/1 hour',
    rateLimitedEmptyPayload:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":100,"remaining":0,"reset":1796083230000} · limit ai-filters:user-paid 100/1 hour',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled GenerateFilters {"aiProviders":null,"payer":null,"user":"user-paid"} · limit ai-filters:user-paid 100/1 hour',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GenerateFilters {"aiProviders":null,"payer":null,"user":"user-paid"} · limit ai-filters:user-paid 100/1 hour',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GenerateFilters {"aiProviders":null,"payer":null,"user":"user-paid"} · limit ai-filters:user-paid 100/1 hour',
    proxy:
      '200 · answer · handled GenerateFilters {"aiProviders":null,"payer":null,"user":"user-paid"} · limit ai-filters:user-paid 100/1 hour',
  },
  'ai.fixQuery': {
    payload:
      '{"context":"public.users(id uuid, email text)","editor":"select emial from users","error":"column \\"emial\\" does not exist","query":"select emial from users","type":"postgres"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "context: missing key, editor: missing key, error: missing key, query: missing key, type: missing key"',
    paid: '200 · answer · handled FixQuery {"aiProviders":null,"payer":{"payer":"tamery"},"user":"user-paid"} · paid slot user-paid',
    free: '403 · FORBIDDEN "To use this feature, a subscription is required. Please subscribe to a Pro plan to continue."',
    freeEmptyPayload:
      '403 · FORBIDDEN "To use this feature, a subscription is required. Please subscribe to a Pro plan to continue."',
    spent:
      '429 · AI_BUDGET_SPENT defined "You\'ve used this month\'s included AI budget and your credits. Add credits or turn on auto top-up to keep going."',
    spentEmptyPayload:
      '400 · BAD_REQUEST "context: missing key, editor: missing key, error: missing key, query: missing key, type: missing key"',
    rateLimited:
      '200 · answer · handled FixQuery {"aiProviders":null,"payer":{"payer":"tamery"},"user":"user-paid"} · paid slot user-paid',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "context: missing key, editor: missing key, error: missing key, query: missing key, type: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled FixQuery {"aiProviders":null,"payer":{"payer":"tamery"},"user":"user-paid"} · paid slot user-paid',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled FixQuery {"aiProviders":null,"payer":{"payer":"tamery"},"user":"user-paid"} · paid slot user-paid',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled FixQuery {"aiProviders":null,"payer":{"payer":"tamery"},"user":"user-paid"} · paid slot user-paid',
    proxy:
      '200 · answer · handled FixQuery {"aiProviders":null,"payer":{"payer":"tamery"},"user":"user-paid"} · paid slot user-paid',
  },
  'ai.judgeStatement': {
    payload:
      '{"chatId":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C","toolCallId":""}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '400 · BAD_REQUEST ": expected object" · limit ai-judge-statement:user-paid 120/1 hour',
    emptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, toolCallId: missing key" · limit ai-judge-statement:user-paid 120/1 hour',
    paid: '200 · answer · handled JudgeStatement {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"} · limit ai-judge-statement:user-paid 120/1 hour',
    free: '403 · FORBIDDEN "To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI."',
    freeEmptyPayload:
      '403 · FORBIDDEN "To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI."',
    spent:
      '429 · AI_BUDGET_SPENT defined "You\'ve used this month\'s included AI budget and your credits. Add credits or turn on auto top-up to keep going." · limit ai-judge-statement:user-spent 120/1 hour',
    spentEmptyPayload:
      '429 · AI_BUDGET_SPENT defined "You\'ve used this month\'s included AI budget and your credits. Add credits or turn on auto top-up to keep going." · limit ai-judge-statement:user-spent 120/1 hour',
    rateLimited:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":120,"remaining":0,"reset":1796083230000} · limit ai-judge-statement:user-paid 120/1 hour',
    rateLimitedEmptyPayload:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":120,"remaining":0,"reset":1796083230000} · limit ai-judge-statement:user-paid 120/1 hour',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled JudgeStatement {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"} · limit ai-judge-statement:user-paid 120/1 hour',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled JudgeStatement {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"} · limit ai-judge-statement:user-paid 120/1 hour',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled JudgeStatement {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"} · limit ai-judge-statement:user-paid 120/1 hour',
    proxy:
      '200 · answer · handled JudgeStatement {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"} · limit ai-judge-statement:user-paid 120/1 hour',
  },
  'ai.models': {
    payload:
      '{"agentIds":["80ddeC3D-C10f-7314-BFAa-738FC7cE24CF","aAd4398B-Eea2-751F-93F5-8cEdffBf96BF","37Ff6AAc-a0ac-7DAe-BBc8-Dc42964cc9e4"]}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "agentIds: missing key"',
    paid: '200 · answer · handled ListChatModels {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled ListChatModels {"aiProviders":[],"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "agentIds: missing key"',
    spent:
      '200 · answer · handled ListChatModels {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "agentIds: missing key"',
    rateLimited:
      '200 · answer · handled ListChatModels {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "agentIds: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ListChatModels {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListChatModels {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListChatModels {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled ListChatModels {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
  },
  'ai.stream': {
    payload:
      '{"chatId":"019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d","connectionResourceId":"019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e","messages":[{"id":"hN3kQ8vX2mPz7RtY","parts":[{"text":"How many users signed up this week?","type":"text"}],"role":"user"}]}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, connectionResourceId: missing key, messages: missing key"',
    paid: '200 · streamed answer, {"last":true} · handled StreamChat {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    free: '403 · FORBIDDEN "To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI."',
    freeEmptyPayload:
      '403 · FORBIDDEN "To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI."',
    spent:
      '429 · AI_BUDGET_SPENT defined "You\'ve used this month\'s included AI budget and your credits. Add credits or turn on auto top-up to keep going."',
    spentEmptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, connectionResourceId: missing key, messages: missing key"',
    rateLimited:
      '200 · streamed answer, {"last":true} · handled StreamChat {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, connectionResourceId: missing key, messages: missing key"',
    declaredFailure:
      '200 · LOCKED "This table needs a password." · handled StreamChat {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    defect:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled StreamChat {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    authApiError:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled StreamChat {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    proxy:
      '200 · streamed answer, {"last":true} · handled StreamChat {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
  },
  'ai.transcribe': {
    payload: '{"audio":{"0":26,"1":69,"2":223,"3":163}}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "audio: missing key"',
    paid: '200 · answer · handled TranscribeDictation {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    free: '403 · FORBIDDEN "To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI."',
    freeEmptyPayload:
      '403 · FORBIDDEN "To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI."',
    spent:
      '429 · AI_BUDGET_SPENT defined "You\'ve used this month\'s included AI budget and your credits. Add credits or turn on auto top-up to keep going."',
    spentEmptyPayload: '400 · BAD_REQUEST "audio: missing key"',
    rateLimited:
      '200 · answer · handled TranscribeDictation {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "audio: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled TranscribeDictation {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled TranscribeDictation {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled TranscribeDictation {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    proxy:
      '200 · answer · handled TranscribeDictation {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
  },
  'ai.updateQuery': {
    payload:
      '{"context":"users(id, name)","editor":"select 1","images":[{"data":{"0":137,"1":80,"2":78,"3":71},"type":"image/png"}],"prompt":"count the users","query":"select 1","type":"postgres"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "context: missing key, editor: missing key, images: missing key, prompt: missing key, query: missing key, type: missing key"',
    paid: '200 · answer · handled UpdateQuery {"aiProviders":null,"payer":{"payer":"tamery"},"user":"user-paid"} · paid slot user-paid',
    free: '403 · FORBIDDEN "To use this feature, a subscription is required. Please subscribe to a Pro plan to continue."',
    freeEmptyPayload:
      '403 · FORBIDDEN "To use this feature, a subscription is required. Please subscribe to a Pro plan to continue."',
    spent:
      '429 · AI_BUDGET_SPENT defined "You\'ve used this month\'s included AI budget and your credits. Add credits or turn on auto top-up to keep going."',
    spentEmptyPayload:
      '400 · BAD_REQUEST "context: missing key, editor: missing key, images: missing key, prompt: missing key, query: missing key, type: missing key"',
    rateLimited:
      '200 · answer · handled UpdateQuery {"aiProviders":null,"payer":{"payer":"tamery"},"user":"user-paid"} · paid slot user-paid',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "context: missing key, editor: missing key, images: missing key, prompt: missing key, query: missing key, type: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled UpdateQuery {"aiProviders":null,"payer":{"payer":"tamery"},"user":"user-paid"} · paid slot user-paid',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled UpdateQuery {"aiProviders":null,"payer":{"payer":"tamery"},"user":"user-paid"} · paid slot user-paid',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled UpdateQuery {"aiProviders":null,"payer":{"payer":"tamery"},"user":"user-paid"} · paid slot user-paid',
    proxy:
      '200 · answer · handled UpdateQuery {"aiProviders":null,"payer":{"payer":"tamery"},"user":"user-paid"} · paid slot user-paid',
  },
  'ai.webSearch': {
    payload: '{"chatId":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C","query":"e"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "chatId: missing key, query: missing key"',
    paid: '200 · answer · handled SearchWeb {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    free: '403 · FORBIDDEN "To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI."',
    freeEmptyPayload:
      '403 · FORBIDDEN "To use the AI chat, subscribe to a Pro plan or add an AI provider in Settings → AI."',
    spent:
      '429 · AI_BUDGET_SPENT defined "You\'ve used this month\'s included AI budget and your credits. Add credits or turn on auto top-up to keep going."',
    spentEmptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, query: missing key"',
    rateLimited:
      '200 · answer · handled SearchWeb {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, query: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SearchWeb {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SearchWeb {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SearchWeb {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
    proxy:
      '200 · answer · handled SearchWeb {"aiProviders":[{"kind":"tamery"}],"payer":{"payer":"tamery"},"user":"user-paid"}',
  },
  banner: {
    signedOut: '200 · answer · handled GetBanner {"payer":null,"user":null}',
    signedOutEmptyPayload:
      '200 · answer · handled GetBanner {"payer":null,"user":null}',
    notAPayload:
      '200 · answer · handled GetBanner {"maybeUser":"user-paid","payer":null,"user":null}',
    emptyPayload:
      '200 · answer · handled GetBanner {"maybeUser":"user-paid","payer":null,"user":null}',
    paid: '200 · answer · handled GetBanner {"maybeUser":"user-paid","payer":null,"user":null}',
    free: '200 · answer · handled GetBanner {"maybeUser":"user-free","payer":null,"user":null}',
    freeEmptyPayload:
      '200 · answer · handled GetBanner {"maybeUser":"user-free","payer":null,"user":null}',
    spent:
      '200 · answer · handled GetBanner {"maybeUser":"user-spent","payer":null,"user":null}',
    spentEmptyPayload:
      '200 · answer · handled GetBanner {"maybeUser":"user-spent","payer":null,"user":null}',
    rateLimited:
      '200 · answer · handled GetBanner {"maybeUser":"user-paid","payer":null,"user":null}',
    rateLimitedEmptyPayload:
      '200 · answer · handled GetBanner {"maybeUser":"user-paid","payer":null,"user":null}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled GetBanner {"maybeUser":"user-paid","payer":null,"user":null}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GetBanner {"maybeUser":"user-paid","payer":null,"user":null}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GetBanner {"maybeUser":"user-paid","payer":null,"user":null}',
    proxy:
      '200 · answer · handled GetBanner {"maybeUser":"user-paid","payer":null,"user":null}',
  },
  'chats.events': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · streamed answer, {"last":true} · handled ChatEvents {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · streamed answer, {"last":true} · handled ChatEvents {"payer":null,"user":"user-paid"}',
    paid: '200 · streamed answer, {"last":true} · handled ChatEvents {"payer":null,"user":"user-paid"}',
    free: '200 · streamed answer, {"last":true} · handled ChatEvents {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ChatEvents {"payer":null,"user":"user-free"}',
    spent:
      '200 · streamed answer, {"last":true} · handled ChatEvents {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ChatEvents {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · streamed answer, {"last":true} · handled ChatEvents {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ChatEvents {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '200 · LOCKED "This table needs a password." · handled ChatEvents {"payer":null,"user":"user-paid"}',
    defect:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled ChatEvents {"payer":null,"user":"user-paid"}',
    authApiError:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled ChatEvents {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · streamed answer, {"last":true} · handled ChatEvents {"payer":null,"user":"user-paid"}',
  },
  'chats.remove': {
    payload: '{"id":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled RemoveChat {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RemoveChat {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled RemoveChat {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled RemoveChat {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RemoveChat {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RemoveChat {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RemoveChat {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RemoveChat {"payer":null,"user":"user-paid"}',
  },
  'chats.saveAgentTurn': {
    payload:
      '{"chatId":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C","connectionResourceId":"FaAd4398-BEea-7251-a73F-58cEdffBf96B","messages":[1.797693134862314e+308],"providerId":"Ff6AAca0-acDA-7eCB-a8Dc-42964cc9e456"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, connectionResourceId: missing key, messages: missing key, providerId: missing key"',
    paid: '200 · answer · handled SaveAgentTurn {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SaveAgentTurn {"aiProviders":[],"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, connectionResourceId: missing key, messages: missing key, providerId: missing key"',
    spent:
      '200 · answer · handled SaveAgentTurn {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, connectionResourceId: missing key, messages: missing key, providerId: missing key"',
    rateLimited:
      '200 · answer · handled SaveAgentTurn {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "chatId: missing key, connectionResourceId: missing key, messages: missing key, providerId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SaveAgentTurn {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SaveAgentTurn {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SaveAgentTurn {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SaveAgentTurn {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
  },
  'chats.sync': {
    payload:
      '[{"id":"019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d","updatedAt":"Date(2026-11-30T12:00:00.000Z)"},{"id":"019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e","updatedAt":"Date(2026-11-30T12:05:00.000Z)"}]',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected array"',
    emptyPayload: '400 · BAD_REQUEST ": expected array"',
    paid: '200 · answer · handled SyncChats {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SyncChats {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    spent:
      '200 · answer · handled SyncChats {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    rateLimited:
      '200 · answer · handled SyncChats {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SyncChats {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SyncChats {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled SyncChats {"payer":null,"user":"user-paid"}',
    proxy: '200 · answer · handled SyncChats {"payer":null,"user":"user-paid"}',
  },
  'chats.update': {
    payload: '{"id":"80ddeC3D-C10f-214C-aAa7-38FC7cE24CFa"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled UpdateChat {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled UpdateChat {"aiProviders":[],"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled UpdateChat {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled UpdateChat {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled UpdateChat {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled UpdateChat {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled UpdateChat {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled UpdateChat {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
  },
  'chatsMessages.events': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · streamed answer, {"last":true} · handled ChatMessageEvents {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · streamed answer, {"last":true} · handled ChatMessageEvents {"payer":null,"user":"user-paid"}',
    paid: '200 · streamed answer, {"last":true} · handled ChatMessageEvents {"payer":null,"user":"user-paid"}',
    free: '200 · streamed answer, {"last":true} · handled ChatMessageEvents {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ChatMessageEvents {"payer":null,"user":"user-free"}',
    spent:
      '200 · streamed answer, {"last":true} · handled ChatMessageEvents {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ChatMessageEvents {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · streamed answer, {"last":true} · handled ChatMessageEvents {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ChatMessageEvents {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '200 · LOCKED "This table needs a password." · handled ChatMessageEvents {"payer":null,"user":"user-paid"}',
    defect:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled ChatMessageEvents {"payer":null,"user":"user-paid"}',
    authApiError:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled ChatMessageEvents {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · streamed answer, {"last":true} · handled ChatMessageEvents {"payer":null,"user":"user-paid"}',
  },
  'chatsMessages.sync': {
    payload:
      '[{"id":"019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d","updatedAt":"Date(2026-11-30T12:00:00.000Z)"},{"id":"019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e","updatedAt":"Date(2026-11-30T12:05:00.000Z)"}]',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected array"',
    emptyPayload: '400 · BAD_REQUEST ": expected array"',
    paid: '200 · answer · handled SyncChatMessages {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SyncChatMessages {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    spent:
      '200 · answer · handled SyncChatMessages {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    rateLimited:
      '200 · answer · handled SyncChatMessages {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SyncChatMessages {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SyncChatMessages {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled SyncChatMessages {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SyncChatMessages {"payer":null,"user":"user-paid"}',
  },
  'chatsMessages.update': {
    payload: '{"id":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C","rating":null}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key, rating: missing key"',
    paid: '200 · answer · handled RateChatMessage {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RateChatMessage {"aiProviders":[],"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, rating: missing key"',
    spent:
      '200 · answer · handled RateChatMessage {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, rating: missing key"',
    rateLimited:
      '200 · answer · handled RateChatMessage {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, rating: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RateChatMessage {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RateChatMessage {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RateChatMessage {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RateChatMessage {"aiProviders":[{"kind":"tamery"}],"payer":null,"user":"user-paid"}',
  },
  'chatsMessagesParts.events': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · streamed answer, {"last":true} · handled ChatMessagePartEvents {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · streamed answer, {"last":true} · handled ChatMessagePartEvents {"payer":null,"user":"user-paid"}',
    paid: '200 · streamed answer, {"last":true} · handled ChatMessagePartEvents {"payer":null,"user":"user-paid"}',
    free: '200 · streamed answer, {"last":true} · handled ChatMessagePartEvents {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ChatMessagePartEvents {"payer":null,"user":"user-free"}',
    spent:
      '200 · streamed answer, {"last":true} · handled ChatMessagePartEvents {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ChatMessagePartEvents {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · streamed answer, {"last":true} · handled ChatMessagePartEvents {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ChatMessagePartEvents {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '200 · LOCKED "This table needs a password." · handled ChatMessagePartEvents {"payer":null,"user":"user-paid"}',
    defect:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled ChatMessagePartEvents {"payer":null,"user":"user-paid"}',
    authApiError:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled ChatMessagePartEvents {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · streamed answer, {"last":true} · handled ChatMessagePartEvents {"payer":null,"user":"user-paid"}',
  },
  'chatsMessagesParts.sync': {
    payload:
      '[{"id":"019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d","updatedAt":"Date(2026-11-30T12:00:00.000Z)"},{"id":"019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e","updatedAt":"Date(2026-11-30T12:05:00.000Z)"}]',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected array"',
    emptyPayload: '400 · BAD_REQUEST ": expected array"',
    paid: '200 · answer · handled SyncChatMessageParts {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SyncChatMessageParts {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    spent:
      '200 · answer · handled SyncChatMessageParts {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    rateLimited:
      '200 · answer · handled SyncChatMessageParts {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SyncChatMessageParts {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SyncChatMessageParts {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled SyncChatMessageParts {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SyncChatMessageParts {"payer":null,"user":"user-paid"}',
  },
  'connectionMachines.create': {
    payload:
      '{"connectionId":"80ddeC3D-C10f-214C-aAa7-38FC7cE24CFa","machineId":"00000000-0000-0000-0000-000000000000"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "connectionId: missing key, machineId: missing key"',
    paid: '200 · answer · handled CreateConnectionMachine {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled CreateConnectionMachine {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "connectionId: missing key, machineId: missing key"',
    spent:
      '200 · answer · handled CreateConnectionMachine {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "connectionId: missing key, machineId: missing key"',
    rateLimited:
      '200 · answer · handled CreateConnectionMachine {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "connectionId: missing key, machineId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled CreateConnectionMachine {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled CreateConnectionMachine {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled CreateConnectionMachine {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled CreateConnectionMachine {"payer":null,"user":"user-paid"}',
  },
  'connectionMachines.events': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionMachineEvents {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionMachineEvents {"payer":null,"user":"user-paid"}',
    paid: '200 · streamed answer, {"last":true} · handled ConnectionMachineEvents {"payer":null,"user":"user-paid"}',
    free: '200 · streamed answer, {"last":true} · handled ConnectionMachineEvents {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionMachineEvents {"payer":null,"user":"user-free"}',
    spent:
      '200 · streamed answer, {"last":true} · handled ConnectionMachineEvents {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionMachineEvents {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · streamed answer, {"last":true} · handled ConnectionMachineEvents {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionMachineEvents {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '200 · LOCKED "This table needs a password." · handled ConnectionMachineEvents {"payer":null,"user":"user-paid"}',
    defect:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled ConnectionMachineEvents {"payer":null,"user":"user-paid"}',
    authApiError:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled ConnectionMachineEvents {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · streamed answer, {"last":true} · handled ConnectionMachineEvents {"payer":null,"user":"user-paid"}',
  },
  'connectionMachines.remove': {
    payload: '{"id":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled RemoveConnectionMachine {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RemoveConnectionMachine {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled RemoveConnectionMachine {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled RemoveConnectionMachine {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RemoveConnectionMachine {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RemoveConnectionMachine {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RemoveConnectionMachine {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RemoveConnectionMachine {"payer":null,"user":"user-paid"}',
  },
  'connectionMachines.sync': {
    payload:
      '[{"id":"80ddeC3D-C10f-7314-BFAa-738FC7cE24CF","updatedAt":"Date(2026-11-30T12:00:00.000Z)"},{"id":"eccABbDC-B103-751e-860a-7353Bb1F986F","updatedAt":"Date(2026-11-30T12:00:00.000Z)"},{"id":"f6AAca0a-cDAe-7CBc-ADc4-2964cc9e4565","updatedAt":"Date(2026-11-30T12:00:00.000Z)"}]',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected array"',
    emptyPayload: '400 · BAD_REQUEST ": expected array"',
    paid: '200 · answer · handled SyncConnectionMachines {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SyncConnectionMachines {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    spent:
      '200 · answer · handled SyncConnectionMachines {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    rateLimited:
      '200 · answer · handled SyncConnectionMachines {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SyncConnectionMachines {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SyncConnectionMachines {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled SyncConnectionMachines {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SyncConnectionMachines {"payer":null,"user":"user-paid"}',
  },
  'connectionMachines.update': {
    payload:
      '{"id":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C","machineId":"4BeccABb-DCB1-7035-8e16-0a7353Bb1F98"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key, machineId: missing key"',
    paid: '200 · answer · handled UpdateConnectionMachine {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled UpdateConnectionMachine {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, machineId: missing key"',
    spent:
      '200 · answer · handled UpdateConnectionMachine {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, machineId: missing key"',
    rateLimited:
      '200 · answer · handled UpdateConnectionMachine {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, machineId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled UpdateConnectionMachine {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled UpdateConnectionMachine {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled UpdateConnectionMachine {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled UpdateConnectionMachine {"payer":null,"user":"user-paid"}',
  },
  'connections.create': {
    payload:
      '{"color":null,"connectionString":"postgres://app:secret@db.example.com:5432/app","createdAt":"Date(2026-11-30T12:00:00.000Z)","id":"019ad2c4-6b21-7e3c-9d4f-6a7b8c9d0e1f","isPasswordExists":true,"label":null,"name":"Production","provider":null,"syncType":"cloud","type":"postgres","workspaceId":"019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "id: missing key, isPasswordExists: missing key, name: missing key, syncType: missing key, type: missing key"',
    paid: '200 · answer · handled CreateConnection {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled CreateConnection {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, isPasswordExists: missing key, name: missing key, syncType: missing key, type: missing key"',
    spent:
      '200 · answer · handled CreateConnection {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, isPasswordExists: missing key, name: missing key, syncType: missing key, type: missing key"',
    rateLimited:
      '200 · answer · handled CreateConnection {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, isPasswordExists: missing key, name: missing key, syncType: missing key, type: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled CreateConnection {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled CreateConnection {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled CreateConnection {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled CreateConnection {"payer":null,"user":"user-paid"}',
  },
  'connections.events': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionEvents {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionEvents {"payer":null,"user":"user-paid"}',
    paid: '200 · streamed answer, {"last":true} · handled ConnectionEvents {"payer":null,"user":"user-paid"}',
    free: '200 · streamed answer, {"last":true} · handled ConnectionEvents {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionEvents {"payer":null,"user":"user-free"}',
    spent:
      '200 · streamed answer, {"last":true} · handled ConnectionEvents {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionEvents {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · streamed answer, {"last":true} · handled ConnectionEvents {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionEvents {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '200 · LOCKED "This table needs a password." · handled ConnectionEvents {"payer":null,"user":"user-paid"}',
    defect:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled ConnectionEvents {"payer":null,"user":"user-paid"}',
    authApiError:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled ConnectionEvents {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · streamed answer, {"last":true} · handled ConnectionEvents {"payer":null,"user":"user-paid"}',
  },
  'connections.move': {
    payload:
      '{"id":"019ad2c4-6b21-7e3c-9d4f-6a7b8c9d0e1f","workspaceId":"019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "id: missing key, workspaceId: missing key"',
    paid: '200 · answer · handled MoveConnection {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled MoveConnection {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, workspaceId: missing key"',
    spent:
      '200 · answer · handled MoveConnection {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, workspaceId: missing key"',
    rateLimited:
      '200 · answer · handled MoveConnection {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, workspaceId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled MoveConnection {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled MoveConnection {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled MoveConnection {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled MoveConnection {"payer":null,"user":"user-paid"}',
  },
  'connections.remove': {
    payload: '{"id":"019ad2c4-6b21-7e3c-9d4f-6a7b8c9d0e1f"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled RemoveConnection {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RemoveConnection {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled RemoveConnection {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled RemoveConnection {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RemoveConnection {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RemoveConnection {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RemoveConnection {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RemoveConnection {"payer":null,"user":"user-paid"}',
  },
  'connections.resolve': {
    payload: '{"id":"019ad2c4-6b21-7e3c-9d4f-6a7b8c9d0e1f"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled ResolveConnection {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled ResolveConnection {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled ResolveConnection {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled ResolveConnection {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ResolveConnection {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ResolveConnection {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled ResolveConnection {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled ResolveConnection {"payer":null,"user":"user-paid"}',
  },
  'connections.sync': {
    payload:
      '[{"id":"019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d","updatedAt":"Date(2026-11-30T12:00:00.000Z)"},{"id":"019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e","updatedAt":"Date(2026-11-30T12:05:00.000Z)"}]',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected array"',
    emptyPayload: '400 · BAD_REQUEST ": expected array"',
    paid: '200 · answer · handled SyncConnections {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SyncConnections {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    spent:
      '200 · answer · handled SyncConnections {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    rateLimited:
      '200 · answer · handled SyncConnections {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SyncConnections {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SyncConnections {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled SyncConnections {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SyncConnections {"payer":null,"user":"user-paid"}',
  },
  'connections.update': {
    payload:
      '{"color":"#3b82f6","connectionString":null,"id":"019ad2c4-6b21-7e3c-9d4f-6a7b8c9d0e1f","isPasswordExists":true,"label":"read only","name":"Production","provider":null,"type":"postgres"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled UpdateConnection {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled UpdateConnection {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled UpdateConnection {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled UpdateConnection {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled UpdateConnection {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled UpdateConnection {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled UpdateConnection {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled UpdateConnection {"payer":null,"user":"user-paid"}',
  },
  'connectionsResources.create': {
    payload:
      '{"connectionId":"019ad2c4-6b21-7e3c-9d4f-6a7b8c9d0e1f","createdAt":"Date(2026-11-30T12:00:00.000Z)","id":"019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e","name":"app"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "connectionId: missing key"',
    paid: '200 · answer · handled CreateConnectionResource {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled CreateConnectionResource {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "connectionId: missing key"',
    spent:
      '200 · answer · handled CreateConnectionResource {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "connectionId: missing key"',
    rateLimited:
      '200 · answer · handled CreateConnectionResource {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "connectionId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled CreateConnectionResource {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled CreateConnectionResource {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled CreateConnectionResource {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled CreateConnectionResource {"payer":null,"user":"user-paid"}',
  },
  'connectionsResources.events': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionResourceEvents {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionResourceEvents {"payer":null,"user":"user-paid"}',
    paid: '200 · streamed answer, {"last":true} · handled ConnectionResourceEvents {"payer":null,"user":"user-paid"}',
    free: '200 · streamed answer, {"last":true} · handled ConnectionResourceEvents {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionResourceEvents {"payer":null,"user":"user-free"}',
    spent:
      '200 · streamed answer, {"last":true} · handled ConnectionResourceEvents {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionResourceEvents {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · streamed answer, {"last":true} · handled ConnectionResourceEvents {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · streamed answer, {"last":true} · handled ConnectionResourceEvents {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '200 · LOCKED "This table needs a password." · handled ConnectionResourceEvents {"payer":null,"user":"user-paid"}',
    defect:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled ConnectionResourceEvents {"payer":null,"user":"user-paid"}',
    authApiError:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled ConnectionResourceEvents {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · streamed answer, {"last":true} · handled ConnectionResourceEvents {"payer":null,"user":"user-paid"}',
  },
  'connectionsResources.remove': {
    payload: '{"id":"019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled RemoveConnectionResource {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RemoveConnectionResource {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled RemoveConnectionResource {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled RemoveConnectionResource {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RemoveConnectionResource {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RemoveConnectionResource {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RemoveConnectionResource {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RemoveConnectionResource {"payer":null,"user":"user-paid"}',
  },
  'connectionsResources.sync': {
    payload:
      '[{"id":"019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d","updatedAt":"Date(2026-11-30T12:00:00.000Z)"},{"id":"019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e","updatedAt":"Date(2026-11-30T12:05:00.000Z)"}]',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected array"',
    emptyPayload: '400 · BAD_REQUEST ": expected array"',
    paid: '200 · answer · handled SyncConnectionResources {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SyncConnectionResources {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    spent:
      '200 · answer · handled SyncConnectionResources {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    rateLimited:
      '200 · answer · handled SyncConnectionResources {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SyncConnectionResources {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SyncConnectionResources {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled SyncConnectionResources {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SyncConnectionResources {"payer":null,"user":"user-paid"}',
  },
  contact: {
    payload: '{"message":"\\t"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '400 · BAD_REQUEST ": expected object" · limit contact:user-paid 5/1 hour',
    emptyPayload:
      '400 · BAD_REQUEST "message: missing key" · limit contact:user-paid 5/1 hour',
    paid: '200 · answer · handled ContactSupport {"payer":null,"user":"user-paid"} · limit contact:user-paid 5/1 hour',
    free: '200 · answer · handled ContactSupport {"payer":null,"user":"user-free"} · limit contact:user-free 5/1 hour',
    freeEmptyPayload:
      '400 · BAD_REQUEST "message: missing key" · limit contact:user-free 5/1 hour',
    spent:
      '200 · answer · handled ContactSupport {"payer":null,"user":"user-spent"} · limit contact:user-spent 5/1 hour',
    spentEmptyPayload:
      '400 · BAD_REQUEST "message: missing key" · limit contact:user-spent 5/1 hour',
    rateLimited:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":5,"remaining":0,"reset":1796083230000} · limit contact:user-paid 5/1 hour',
    rateLimitedEmptyPayload:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":5,"remaining":0,"reset":1796083230000} · limit contact:user-paid 5/1 hour',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ContactSupport {"payer":null,"user":"user-paid"} · limit contact:user-paid 5/1 hour',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ContactSupport {"payer":null,"user":"user-paid"} · limit contact:user-paid 5/1 hour',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled ContactSupport {"payer":null,"user":"user-paid"} · limit contact:user-paid 5/1 hour',
    proxy:
      '200 · answer · handled ContactSupport {"payer":null,"user":"user-paid"} · limit contact:user-paid 5/1 hour',
  },
  contactSales: {
    payload: '{"email":"B@N.Au","message":"y"}',
    signedOut:
      '200 · answer · handled ContactSales {"payer":null,"user":null} · limit contact-sales:203.0.113.9 5/1 hour',
    signedOutEmptyPayload:
      '400 · BAD_REQUEST "email: missing key, message: missing key" · limit contact-sales:203.0.113.9 5/1 hour',
    notAPayload:
      '400 · BAD_REQUEST ": expected object" · limit contact-sales:203.0.113.9 5/1 hour',
    emptyPayload:
      '400 · BAD_REQUEST "email: missing key, message: missing key" · limit contact-sales:203.0.113.9 5/1 hour',
    paid: '200 · answer · handled ContactSales {"maybeUser":"user-paid","payer":null,"user":null} · limit contact-sales:203.0.113.9 5/1 hour',
    free: '200 · answer · handled ContactSales {"maybeUser":"user-free","payer":null,"user":null} · limit contact-sales:203.0.113.9 5/1 hour',
    freeEmptyPayload:
      '400 · BAD_REQUEST "email: missing key, message: missing key" · limit contact-sales:203.0.113.9 5/1 hour',
    spent:
      '200 · answer · handled ContactSales {"maybeUser":"user-spent","payer":null,"user":null} · limit contact-sales:203.0.113.9 5/1 hour',
    spentEmptyPayload:
      '400 · BAD_REQUEST "email: missing key, message: missing key" · limit contact-sales:203.0.113.9 5/1 hour',
    rateLimited:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":5,"remaining":0,"reset":1796083230000} · limit contact-sales:203.0.113.9 5/1 hour',
    rateLimitedEmptyPayload:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":5,"remaining":0,"reset":1796083230000} · limit contact-sales:203.0.113.9 5/1 hour',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ContactSales {"maybeUser":"user-paid","payer":null,"user":null} · limit contact-sales:203.0.113.9 5/1 hour',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ContactSales {"maybeUser":"user-paid","payer":null,"user":null} · limit contact-sales:203.0.113.9 5/1 hour',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ContactSales {"maybeUser":"user-paid","payer":null,"user":null} · limit contact-sales:203.0.113.9 5/1 hour',
    proxy:
      '200 · answer · handled ContactSales {"maybeUser":"user-paid","payer":null,"user":null} · limit contact-sales:203.0.113.9 5/1 hour',
  },
  hasPasskey: {
    payload: '{"email":"B@N.Au"}',
    signedOut:
      '200 · answer · handled HasPasskey {"payer":null,"user":null} · limit has-passkey:203.0.113.9 20/1 hour',
    signedOutEmptyPayload:
      '400 · BAD_REQUEST "email: missing key" · limit has-passkey:203.0.113.9 20/1 hour',
    notAPayload:
      '400 · BAD_REQUEST ": expected object" · limit has-passkey:203.0.113.9 20/1 hour',
    emptyPayload:
      '400 · BAD_REQUEST "email: missing key" · limit has-passkey:203.0.113.9 20/1 hour',
    paid: '200 · answer · handled HasPasskey {"payer":null,"user":null} · limit has-passkey:203.0.113.9 20/1 hour',
    free: '200 · answer · handled HasPasskey {"payer":null,"user":null} · limit has-passkey:203.0.113.9 20/1 hour',
    freeEmptyPayload:
      '400 · BAD_REQUEST "email: missing key" · limit has-passkey:203.0.113.9 20/1 hour',
    spent:
      '200 · answer · handled HasPasskey {"payer":null,"user":null} · limit has-passkey:203.0.113.9 20/1 hour',
    spentEmptyPayload:
      '400 · BAD_REQUEST "email: missing key" · limit has-passkey:203.0.113.9 20/1 hour',
    rateLimited:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":20,"remaining":0,"reset":1796083230000} · limit has-passkey:203.0.113.9 20/1 hour',
    rateLimitedEmptyPayload:
      '429 · TOO_MANY_REQUESTS "Too Many Requests" {"limit":20,"remaining":0,"reset":1796083230000} · limit has-passkey:203.0.113.9 20/1 hour',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled HasPasskey {"payer":null,"user":null} · limit has-passkey:203.0.113.9 20/1 hour',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled HasPasskey {"payer":null,"user":null} · limit has-passkey:203.0.113.9 20/1 hour',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled HasPasskey {"payer":null,"user":null} · limit has-passkey:203.0.113.9 20/1 hour',
    proxy:
      '200 · answer · handled HasPasskey {"payer":null,"user":null} · limit has-passkey:203.0.113.9 20/1 hour',
  },
  'internal.proxy.resolveConnectionString': {
    signedOut: '403 · FORBIDDEN defined "Invalid proxy token"',
    signedOutEmptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    notAPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    emptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    paid: '403 · FORBIDDEN defined "Invalid proxy token"',
    free: '403 · FORBIDDEN defined "Invalid proxy token"',
    freeEmptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    spent: '403 · FORBIDDEN defined "Invalid proxy token"',
    spentEmptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    rateLimited: '403 · FORBIDDEN defined "Invalid proxy token"',
    rateLimitedEmptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    declaredFailure: '403 · FORBIDDEN defined "Invalid proxy token"',
    defect: '403 · FORBIDDEN defined "Invalid proxy token"',
    authApiError: '403 · FORBIDDEN defined "Invalid proxy token"',
    proxy:
      '200 · answer · handled ResolveConnectionString {"payer":null,"user":"user-paid"}',
  },
  'internal.shares.report': {
    signedOut: '403 · FORBIDDEN defined "Invalid proxy token"',
    signedOutEmptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    notAPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    emptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    paid: '403 · FORBIDDEN defined "Invalid proxy token"',
    free: '403 · FORBIDDEN defined "Invalid proxy token"',
    freeEmptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    spent: '403 · FORBIDDEN defined "Invalid proxy token"',
    spentEmptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    rateLimited: '403 · FORBIDDEN defined "Invalid proxy token"',
    rateLimitedEmptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    declaredFailure: '403 · FORBIDDEN defined "Invalid proxy token"',
    defect: '403 · FORBIDDEN defined "Invalid proxy token"',
    authApiError: '403 · FORBIDDEN defined "Invalid proxy token"',
    proxy: '200 · answer · handled ReportShare {"payer":null,"user":null}',
  },
  'internal.shares.resolve': {
    signedOut: '403 · FORBIDDEN defined "Invalid proxy token"',
    signedOutEmptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    notAPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    emptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    paid: '403 · FORBIDDEN defined "Invalid proxy token"',
    free: '403 · FORBIDDEN defined "Invalid proxy token"',
    freeEmptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    spent: '403 · FORBIDDEN defined "Invalid proxy token"',
    spentEmptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    rateLimited: '403 · FORBIDDEN defined "Invalid proxy token"',
    rateLimitedEmptyPayload: '403 · FORBIDDEN defined "Invalid proxy token"',
    declaredFailure: '403 · FORBIDDEN defined "Invalid proxy token"',
    defect: '403 · FORBIDDEN defined "Invalid proxy token"',
    authApiError: '403 · FORBIDDEN defined "Invalid proxy token"',
    proxy: '200 · answer · handled ResolveShare {"payer":null,"user":null}',
  },
  'machines.events': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · streamed answer, {"last":true} · handled MachineEvents {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · streamed answer, {"last":true} · handled MachineEvents {"payer":null,"user":"user-paid"}',
    paid: '200 · streamed answer, {"last":true} · handled MachineEvents {"payer":null,"user":"user-paid"}',
    free: '200 · streamed answer, {"last":true} · handled MachineEvents {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · streamed answer, {"last":true} · handled MachineEvents {"payer":null,"user":"user-free"}',
    spent:
      '200 · streamed answer, {"last":true} · handled MachineEvents {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · streamed answer, {"last":true} · handled MachineEvents {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · streamed answer, {"last":true} · handled MachineEvents {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · streamed answer, {"last":true} · handled MachineEvents {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '200 · LOCKED "This table needs a password." · handled MachineEvents {"payer":null,"user":"user-paid"}',
    defect:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled MachineEvents {"payer":null,"user":"user-paid"}',
    authApiError:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled MachineEvents {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · streamed answer, {"last":true} · handled MachineEvents {"payer":null,"user":"user-paid"}',
  },
  'machines.register': {
    payload:
      '{"id":"019ad2c4-6e54-716f-8072-9d0e1f203142","name":"build-server","urls":["https://build.example.com","http://127.0.0.1:4821"]}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "id: missing key, name: missing key, urls: missing key"',
    paid: '200 · answer · handled RegisterMachine {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RegisterMachine {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, name: missing key, urls: missing key"',
    spent:
      '200 · answer · handled RegisterMachine {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, name: missing key, urls: missing key"',
    rateLimited:
      '200 · answer · handled RegisterMachine {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "id: missing key, name: missing key, urls: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RegisterMachine {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RegisterMachine {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RegisterMachine {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RegisterMachine {"payer":null,"user":"user-paid"}',
  },
  'machines.remove': {
    payload: '{"id":"019ad2c4-6e54-716f-8072-9d0e1f203142"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled RemoveMachine {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RemoveMachine {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled RemoveMachine {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled RemoveMachine {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RemoveMachine {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RemoveMachine {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RemoveMachine {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RemoveMachine {"payer":null,"user":"user-paid"}',
  },
  'machines.sync': {
    payload:
      '[{"id":"80ddeC3D-C10f-7314-BFAa-738FC7cE24CF","updatedAt":"Date(2026-11-30T12:00:00.000Z)"},{"id":"eccABbDC-B103-751e-860a-7353Bb1F986F","updatedAt":"Date(2026-11-30T12:00:00.000Z)"},{"id":"f6AAca0a-cDAe-7CBc-ADc4-2964cc9e4565","updatedAt":"Date(2026-11-30T12:00:00.000Z)"}]',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected array"',
    emptyPayload: '400 · BAD_REQUEST ": expected array"',
    paid: '200 · answer · handled SyncMachines {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SyncMachines {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    spent:
      '200 · answer · handled SyncMachines {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    rateLimited:
      '200 · answer · handled SyncMachines {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SyncMachines {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SyncMachines {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled SyncMachines {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SyncMachines {"payer":null,"user":"user-paid"}',
  },
  'queries.create': {
    payload:
      '{"connectionResourceId":"019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e","createdAt":"Date(2026-11-30T12:00:00.000Z)","id":"019ad2c4-6d43-705e-bf61-8c9d0e1f2031","name":"Weekly signups","query":"select count(*) from users where created_at > now() - interval \'7 days\'"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "connectionResourceId: missing key, name: missing key, query: missing key"',
    paid: '200 · answer · handled CreateSavedQuery {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled CreateSavedQuery {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "connectionResourceId: missing key, name: missing key, query: missing key"',
    spent:
      '200 · answer · handled CreateSavedQuery {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "connectionResourceId: missing key, name: missing key, query: missing key"',
    rateLimited:
      '200 · answer · handled CreateSavedQuery {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "connectionResourceId: missing key, name: missing key, query: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled CreateSavedQuery {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled CreateSavedQuery {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled CreateSavedQuery {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled CreateSavedQuery {"payer":null,"user":"user-paid"}',
  },
  'queries.events': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · streamed answer, {"last":true} · handled SavedQueryEvents {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · streamed answer, {"last":true} · handled SavedQueryEvents {"payer":null,"user":"user-paid"}',
    paid: '200 · streamed answer, {"last":true} · handled SavedQueryEvents {"payer":null,"user":"user-paid"}',
    free: '200 · streamed answer, {"last":true} · handled SavedQueryEvents {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · streamed answer, {"last":true} · handled SavedQueryEvents {"payer":null,"user":"user-free"}',
    spent:
      '200 · streamed answer, {"last":true} · handled SavedQueryEvents {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · streamed answer, {"last":true} · handled SavedQueryEvents {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · streamed answer, {"last":true} · handled SavedQueryEvents {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · streamed answer, {"last":true} · handled SavedQueryEvents {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '200 · LOCKED "This table needs a password." · handled SavedQueryEvents {"payer":null,"user":"user-paid"}',
    defect:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled SavedQueryEvents {"payer":null,"user":"user-paid"}',
    authApiError:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled SavedQueryEvents {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · streamed answer, {"last":true} · handled SavedQueryEvents {"payer":null,"user":"user-paid"}',
  },
  'queries.remove': {
    payload: '{"id":"019ad2c4-6d43-705e-bf61-8c9d0e1f2031"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled RemoveSavedQuery {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RemoveSavedQuery {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled RemoveSavedQuery {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled RemoveSavedQuery {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RemoveSavedQuery {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RemoveSavedQuery {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RemoveSavedQuery {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RemoveSavedQuery {"payer":null,"user":"user-paid"}',
  },
  'queries.sync': {
    payload:
      '[{"id":"019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d","updatedAt":"Date(2026-11-30T12:00:00.000Z)"},{"id":"019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e","updatedAt":"Date(2026-11-30T12:05:00.000Z)"}]',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected array"',
    emptyPayload: '400 · BAD_REQUEST ": expected array"',
    paid: '200 · answer · handled SyncSavedQueries {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SyncSavedQueries {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    spent:
      '200 · answer · handled SyncSavedQueries {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    rateLimited:
      '200 · answer · handled SyncSavedQueries {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SyncSavedQueries {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SyncSavedQueries {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled SyncSavedQueries {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SyncSavedQueries {"payer":null,"user":"user-paid"}',
  },
  'queries.update': {
    payload:
      '{"id":"019ad2c4-6d43-705e-bf61-8c9d0e1f2031","name":"Signups this week"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled UpdateSavedQuery {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled UpdateSavedQuery {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled UpdateSavedQuery {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled UpdateSavedQuery {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled UpdateSavedQuery {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled UpdateSavedQuery {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled UpdateSavedQuery {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled UpdateSavedQuery {"payer":null,"user":"user-paid"}',
  },
  releases: {
    signedOut: '200 · answer · handled ListReleases {"payer":null,"user":null}',
    signedOutEmptyPayload:
      '200 · answer · handled ListReleases {"payer":null,"user":null}',
    notAPayload:
      '200 · answer · handled ListReleases {"payer":null,"user":null}',
    emptyPayload:
      '200 · answer · handled ListReleases {"payer":null,"user":null}',
    paid: '200 · answer · handled ListReleases {"payer":null,"user":null}',
    free: '200 · answer · handled ListReleases {"payer":null,"user":null}',
    freeEmptyPayload:
      '200 · answer · handled ListReleases {"payer":null,"user":null}',
    spent: '200 · answer · handled ListReleases {"payer":null,"user":null}',
    spentEmptyPayload:
      '200 · answer · handled ListReleases {"payer":null,"user":null}',
    rateLimited:
      '200 · answer · handled ListReleases {"payer":null,"user":null}',
    rateLimitedEmptyPayload:
      '200 · answer · handled ListReleases {"payer":null,"user":null}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ListReleases {"payer":null,"user":null}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListReleases {"payer":null,"user":null}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListReleases {"payer":null,"user":null}',
    proxy: '200 · answer · handled ListReleases {"payer":null,"user":null}',
  },
  'schemaNotes.create': {
    payload:
      '{"connectionResourceId":"80ddeC3D-C10f-214C-aAa7-38FC7cE24CFa","note":""}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "connectionResourceId: missing key, note: missing key"',
    paid: '200 · answer · handled CreateSchemaNote {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled CreateSchemaNote {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "connectionResourceId: missing key, note: missing key"',
    spent:
      '200 · answer · handled CreateSchemaNote {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "connectionResourceId: missing key, note: missing key"',
    rateLimited:
      '200 · answer · handled CreateSchemaNote {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "connectionResourceId: missing key, note: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled CreateSchemaNote {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled CreateSchemaNote {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled CreateSchemaNote {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled CreateSchemaNote {"payer":null,"user":"user-paid"}',
  },
  'schemaNotes.events': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · streamed answer, {"last":true} · handled SchemaNoteEvents {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · streamed answer, {"last":true} · handled SchemaNoteEvents {"payer":null,"user":"user-paid"}',
    paid: '200 · streamed answer, {"last":true} · handled SchemaNoteEvents {"payer":null,"user":"user-paid"}',
    free: '200 · streamed answer, {"last":true} · handled SchemaNoteEvents {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · streamed answer, {"last":true} · handled SchemaNoteEvents {"payer":null,"user":"user-free"}',
    spent:
      '200 · streamed answer, {"last":true} · handled SchemaNoteEvents {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · streamed answer, {"last":true} · handled SchemaNoteEvents {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · streamed answer, {"last":true} · handled SchemaNoteEvents {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · streamed answer, {"last":true} · handled SchemaNoteEvents {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '200 · LOCKED "This table needs a password." · handled SchemaNoteEvents {"payer":null,"user":"user-paid"}',
    defect:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled SchemaNoteEvents {"payer":null,"user":"user-paid"}',
    authApiError:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled SchemaNoteEvents {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · streamed answer, {"last":true} · handled SchemaNoteEvents {"payer":null,"user":"user-paid"}',
  },
  'schemaNotes.remove': {
    payload: '{"id":"480ddeC3-DC10-7f31-9CFA-a738FC7cE24C"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled RemoveSchemaNote {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RemoveSchemaNote {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled RemoveSchemaNote {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled RemoveSchemaNote {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RemoveSchemaNote {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RemoveSchemaNote {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RemoveSchemaNote {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RemoveSchemaNote {"payer":null,"user":"user-paid"}',
  },
  'schemaNotes.sync': {
    payload:
      '[{"id":"80ddeC3D-C10f-7314-BFAa-738FC7cE24CF","updatedAt":"Date(2026-11-30T12:00:00.000Z)"},{"id":"eccABbDC-B103-751e-860a-7353Bb1F986F","updatedAt":"Date(2026-11-30T12:00:00.000Z)"},{"id":"f6AAca0a-cDAe-7CBc-ADc4-2964cc9e4565","updatedAt":"Date(2026-11-30T12:00:00.000Z)"}]',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected array"',
    emptyPayload: '400 · BAD_REQUEST ": expected array"',
    paid: '200 · answer · handled SyncSchemaNotes {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SyncSchemaNotes {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    spent:
      '200 · answer · handled SyncSchemaNotes {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    rateLimited:
      '200 · answer · handled SyncSchemaNotes {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SyncSchemaNotes {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SyncSchemaNotes {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled SyncSchemaNotes {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SyncSchemaNotes {"payer":null,"user":"user-paid"}',
  },
  'schemaNotes.update': {
    payload: '{"id":"80ddeC3D-C10f-214C-aAa7-38FC7cE24CFa"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled UpdateSchemaNote {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled UpdateSchemaNote {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled UpdateSchemaNote {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled UpdateSchemaNote {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled UpdateSchemaNote {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled UpdateSchemaNote {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled UpdateSchemaNote {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled UpdateSchemaNote {"payer":null,"user":"user-paid"}',
  },
  'shares.list': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · answer · handled ListShares {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · answer · handled ListShares {"payer":null,"user":"user-paid"}',
    paid: '200 · answer · handled ListShares {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled ListShares {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · answer · handled ListShares {"payer":null,"user":"user-free"}',
    spent:
      '200 · answer · handled ListShares {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · answer · handled ListShares {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · answer · handled ListShares {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · answer · handled ListShares {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ListShares {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListShares {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled ListShares {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled ListShares {"payer":null,"user":"user-paid"}',
  },
  'shares.remove': {
    payload: '{"id":"7caB0952-Ff63-8d6c-aFcF-Fdb1Fef7E1e4"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "id: missing key"',
    paid: '200 · answer · handled RemoveShare {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RemoveShare {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    spent:
      '200 · answer · handled RemoveShare {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    rateLimited:
      '200 · answer · handled RemoveShare {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "id: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RemoveShare {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RemoveShare {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RemoveShare {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RemoveShare {"payer":null,"user":"user-paid"}',
  },
  'shares.save': {
    payload:
      '{"columnTypes":[{"id":"id","type":"uuid"},{"id":"email","type":"text"},{"id":"status","type":"text"}],"columns":[{"id":"id","kind":"text","type":"uuid"},{"id":"email","kind":"text","type":"text"}],"filters":[{"column":"status","ref":{"label":"Equal","operator":"eq","symbol":"="},"values":["active"]}],"orderBy":{"email":"ASC"},"schema":"public","table":"users","connectionResourceId":"019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e","description":null,"expiresAt":null,"id":null,"maxRows":1000,"name":"Active users","password":{"kind":"set","password":null},"refresh":"live"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "columnTypes: missing key, columns: missing key, filters: missing key, orderBy: missing key, schema: missing key, table: missing key, connectionResourceId: missing key, description: missing key, expiresAt: missing key, maxRows: missing key, name: missing key, refresh: missing key"',
    paid: '200 · answer · handled SaveShare {"aiProviders":null,"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SaveShare {"aiProviders":null,"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "columnTypes: missing key, columns: missing key, filters: missing key, orderBy: missing key, schema: missing key, table: missing key, connectionResourceId: missing key, description: missing key, expiresAt: missing key, maxRows: missing key, name: missing key, refresh: missing key"',
    spent:
      '200 · answer · handled SaveShare {"aiProviders":null,"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "columnTypes: missing key, columns: missing key, filters: missing key, orderBy: missing key, schema: missing key, table: missing key, connectionResourceId: missing key, description: missing key, expiresAt: missing key, maxRows: missing key, name: missing key, refresh: missing key"',
    rateLimited:
      '200 · answer · handled SaveShare {"aiProviders":null,"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "columnTypes: missing key, columns: missing key, filters: missing key, orderBy: missing key, schema: missing key, table: missing key, connectionResourceId: missing key, description: missing key, expiresAt: missing key, maxRows: missing key, name: missing key, refresh: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SaveShare {"aiProviders":null,"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SaveShare {"aiProviders":null,"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SaveShare {"aiProviders":null,"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SaveShare {"aiProviders":null,"payer":null,"user":"user-paid"}',
  },
  'usage.get': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · answer · handled GetUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · answer · handled GetUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
    paid: '200 · answer · handled GetUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled GetUsage {"aiProviders":null,"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · answer · handled GetUsage {"aiProviders":null,"payer":null,"user":"user-free"}',
    spent:
      '200 · answer · handled GetUsage {"aiProviders":null,"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · answer · handled GetUsage {"aiProviders":null,"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · answer · handled GetUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · answer · handled GetUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled GetUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GetUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GetUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled GetUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
  },
  'usage.record': {
    payload: '{"feature":"mcp"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "feature: missing key"',
    paid: '200 · answer · handled RecordUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RecordUsage {"aiProviders":null,"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "feature: missing key"',
    spent:
      '200 · answer · handled RecordUsage {"aiProviders":null,"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "feature: missing key"',
    rateLimited:
      '200 · answer · handled RecordUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "feature: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RecordUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RecordUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RecordUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RecordUsage {"aiProviders":null,"payer":null,"user":"user-paid"}',
  },
  userCount: {
    signedOut: '200 · answer · handled GetUserCount {"payer":null,"user":null}',
    signedOutEmptyPayload:
      '200 · answer · handled GetUserCount {"payer":null,"user":null}',
    notAPayload:
      '200 · answer · handled GetUserCount {"payer":null,"user":null}',
    emptyPayload:
      '200 · answer · handled GetUserCount {"payer":null,"user":null}',
    paid: '200 · answer · handled GetUserCount {"payer":null,"user":null}',
    free: '200 · answer · handled GetUserCount {"payer":null,"user":null}',
    freeEmptyPayload:
      '200 · answer · handled GetUserCount {"payer":null,"user":null}',
    spent: '200 · answer · handled GetUserCount {"payer":null,"user":null}',
    spentEmptyPayload:
      '200 · answer · handled GetUserCount {"payer":null,"user":null}',
    rateLimited:
      '200 · answer · handled GetUserCount {"payer":null,"user":null}',
    rateLimitedEmptyPayload:
      '200 · answer · handled GetUserCount {"payer":null,"user":null}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled GetUserCount {"payer":null,"user":null}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GetUserCount {"payer":null,"user":null}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled GetUserCount {"payer":null,"user":null}',
    proxy: '200 · answer · handled GetUserCount {"payer":null,"user":null}',
  },
  'workspaces.acceptInvitation': {
    payload: '{"invitationId":"kP4xR7mN2qL9vT3wY8zB5cD1fG6hJ0sA"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "invitationId: missing key"',
    paid: '200 · answer · handled AcceptWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled AcceptWorkspaceInvitation {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "invitationId: missing key"',
    spent:
      '200 · answer · handled AcceptWorkspaceInvitation {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "invitationId: missing key"',
    rateLimited:
      '200 · answer · handled AcceptWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "invitationId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled AcceptWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled AcceptWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled AcceptWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled AcceptWorkspaceInvitation {"payer":null,"user":"user-paid"}',
  },
  'workspaces.cancelInvitation': {
    payload: '{"invitationId":"kP4xR7mN2qL9vT3wY8zB5cD1fG6hJ0sA"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "invitationId: missing key"',
    paid: '200 · answer · handled CancelWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled CancelWorkspaceInvitation {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "invitationId: missing key"',
    spent:
      '200 · answer · handled CancelWorkspaceInvitation {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "invitationId: missing key"',
    rateLimited:
      '200 · answer · handled CancelWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "invitationId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled CancelWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled CancelWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled CancelWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled CancelWorkspaceInvitation {"payer":null,"user":"user-paid"}',
  },
  'workspaces.create': {
    payload: '{"name":"Acme"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "name: missing key"',
    paid: '200 · answer · handled CreateWorkspace {"aiProviders":null,"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled CreateWorkspace {"aiProviders":null,"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "name: missing key"',
    spent:
      '200 · answer · handled CreateWorkspace {"aiProviders":null,"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "name: missing key"',
    rateLimited:
      '200 · answer · handled CreateWorkspace {"aiProviders":null,"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "name: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled CreateWorkspace {"aiProviders":null,"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled CreateWorkspace {"aiProviders":null,"payer":null,"user":"user-paid"}',
    authApiError:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled CreateWorkspace {"aiProviders":null,"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled CreateWorkspace {"aiProviders":null,"payer":null,"user":"user-paid"}',
  },
  'workspaces.events': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · streamed answer, {"last":true} · handled WorkspaceEvents {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · streamed answer, {"last":true} · handled WorkspaceEvents {"payer":null,"user":"user-paid"}',
    paid: '200 · streamed answer, {"last":true} · handled WorkspaceEvents {"payer":null,"user":"user-paid"}',
    free: '200 · streamed answer, {"last":true} · handled WorkspaceEvents {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · streamed answer, {"last":true} · handled WorkspaceEvents {"payer":null,"user":"user-free"}',
    spent:
      '200 · streamed answer, {"last":true} · handled WorkspaceEvents {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · streamed answer, {"last":true} · handled WorkspaceEvents {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · streamed answer, {"last":true} · handled WorkspaceEvents {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · streamed answer, {"last":true} · handled WorkspaceEvents {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '200 · LOCKED "This table needs a password." · handled WorkspaceEvents {"payer":null,"user":"user-paid"}',
    defect:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled WorkspaceEvents {"payer":null,"user":"user-paid"}',
    authApiError:
      '200 · INTERNAL_SERVER_ERROR "Internal Server Error" · handled WorkspaceEvents {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · streamed answer, {"last":true} · handled WorkspaceEvents {"payer":null,"user":"user-paid"}',
  },
  'workspaces.invitations': {
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload:
      '200 · answer · handled ListWorkspaceInvitations {"payer":null,"user":"user-paid"}',
    emptyPayload:
      '200 · answer · handled ListWorkspaceInvitations {"payer":null,"user":"user-paid"}',
    paid: '200 · answer · handled ListWorkspaceInvitations {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled ListWorkspaceInvitations {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '200 · answer · handled ListWorkspaceInvitations {"payer":null,"user":"user-free"}',
    spent:
      '200 · answer · handled ListWorkspaceInvitations {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '200 · answer · handled ListWorkspaceInvitations {"payer":null,"user":"user-spent"}',
    rateLimited:
      '200 · answer · handled ListWorkspaceInvitations {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '200 · answer · handled ListWorkspaceInvitations {"payer":null,"user":"user-paid"}',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ListWorkspaceInvitations {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListWorkspaceInvitations {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled ListWorkspaceInvitations {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled ListWorkspaceInvitations {"payer":null,"user":"user-paid"}',
  },
  'workspaces.invite': {
    payload:
      '{"email":"dana@acme.example","role":"editor","workspaceId":"019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "email: missing key, role: missing key, workspaceId: missing key"',
    paid: '200 · answer · handled InviteWorkspaceMember {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled InviteWorkspaceMember {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "email: missing key, role: missing key, workspaceId: missing key"',
    spent:
      '200 · answer · handled InviteWorkspaceMember {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "email: missing key, role: missing key, workspaceId: missing key"',
    rateLimited:
      '200 · answer · handled InviteWorkspaceMember {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "email: missing key, role: missing key, workspaceId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled InviteWorkspaceMember {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled InviteWorkspaceMember {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled InviteWorkspaceMember {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled InviteWorkspaceMember {"payer":null,"user":"user-paid"}',
  },
  'workspaces.leave': {
    payload: '{"workspaceId":"019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "workspaceId: missing key"',
    paid: '200 · answer · handled LeaveWorkspace {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled LeaveWorkspace {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "workspaceId: missing key"',
    spent:
      '200 · answer · handled LeaveWorkspace {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "workspaceId: missing key"',
    rateLimited:
      '200 · answer · handled LeaveWorkspace {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "workspaceId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled LeaveWorkspace {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled LeaveWorkspace {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled LeaveWorkspace {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled LeaveWorkspace {"payer":null,"user":"user-paid"}',
  },
  'workspaces.members': {
    payload: '{"workspaceId":"019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "workspaceId: missing key"',
    paid: '200 · answer · handled ListWorkspaceMembers {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled ListWorkspaceMembers {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "workspaceId: missing key"',
    spent:
      '200 · answer · handled ListWorkspaceMembers {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "workspaceId: missing key"',
    rateLimited:
      '200 · answer · handled ListWorkspaceMembers {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "workspaceId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled ListWorkspaceMembers {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled ListWorkspaceMembers {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled ListWorkspaceMembers {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled ListWorkspaceMembers {"payer":null,"user":"user-paid"}',
  },
  'workspaces.rejectInvitation': {
    payload: '{"invitationId":"kP4xR7mN2qL9vT3wY8zB5cD1fG6hJ0sA"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload: '400 · BAD_REQUEST "invitationId: missing key"',
    paid: '200 · answer · handled RejectWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RejectWorkspaceInvitation {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST "invitationId: missing key"',
    spent:
      '200 · answer · handled RejectWorkspaceInvitation {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST "invitationId: missing key"',
    rateLimited:
      '200 · answer · handled RejectWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST "invitationId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RejectWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RejectWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RejectWorkspaceInvitation {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RejectWorkspaceInvitation {"payer":null,"user":"user-paid"}',
  },
  'workspaces.removeMember': {
    payload:
      '{"memberId":"Zq8Wm3Lr6Tn1Xv4Bk9Pc2Hd7Fs5Gj0Ya","workspaceId":"019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "memberId: missing key, workspaceId: missing key"',
    paid: '200 · answer · handled RemoveWorkspaceMember {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RemoveWorkspaceMember {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "memberId: missing key, workspaceId: missing key"',
    spent:
      '200 · answer · handled RemoveWorkspaceMember {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "memberId: missing key, workspaceId: missing key"',
    rateLimited:
      '200 · answer · handled RemoveWorkspaceMember {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "memberId: missing key, workspaceId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RemoveWorkspaceMember {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RemoveWorkspaceMember {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RemoveWorkspaceMember {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RemoveWorkspaceMember {"payer":null,"user":"user-paid"}',
  },
  'workspaces.rename': {
    payload:
      '{"name":"Acme Inc","workspaceId":"019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "name: missing key, workspaceId: missing key"',
    paid: '200 · answer · handled RenameWorkspace {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled RenameWorkspace {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "name: missing key, workspaceId: missing key"',
    spent:
      '200 · answer · handled RenameWorkspace {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "name: missing key, workspaceId: missing key"',
    rateLimited:
      '200 · answer · handled RenameWorkspace {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "name: missing key, workspaceId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled RenameWorkspace {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled RenameWorkspace {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled RenameWorkspace {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled RenameWorkspace {"payer":null,"user":"user-paid"}',
  },
  'workspaces.sync': {
    payload:
      '[{"id":"019ad2c4-5f1e-7c3a-9b2d-4e5f6a7b8c9d","updatedAt":"Date(2026-11-30T12:00:00.000Z)"},{"id":"019ad2c4-6a10-7d2b-8c3e-5f6a7b8c9d0e","updatedAt":"Date(2026-11-30T12:05:00.000Z)"}]',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected array"',
    emptyPayload: '400 · BAD_REQUEST ": expected array"',
    paid: '200 · answer · handled SyncWorkspaces {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled SyncWorkspaces {"payer":null,"user":"user-free"}',
    freeEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    spent:
      '200 · answer · handled SyncWorkspaces {"payer":null,"user":"user-spent"}',
    spentEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    rateLimited:
      '200 · answer · handled SyncWorkspaces {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload: '400 · BAD_REQUEST ": expected array"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled SyncWorkspaces {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled SyncWorkspaces {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled SyncWorkspaces {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled SyncWorkspaces {"payer":null,"user":"user-paid"}',
  },
  'workspaces.updateMemberRole': {
    payload:
      '{"memberId":"Zq8Wm3Lr6Tn1Xv4Bk9Pc2Hd7Fs5Gj0Ya","role":"admin","workspaceId":"019ad2c4-6c32-7f4d-ae50-7b8c9d0e1f20"}',
    signedOut:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    signedOutEmptyPayload:
      '401 · UNAUTHORIZED defined "We could not find your session. Please sign in again."',
    notAPayload: '400 · BAD_REQUEST ": expected object"',
    emptyPayload:
      '400 · BAD_REQUEST "memberId: missing key, role: missing key, workspaceId: missing key"',
    paid: '200 · answer · handled UpdateWorkspaceMemberRole {"payer":null,"user":"user-paid"}',
    free: '200 · answer · handled UpdateWorkspaceMemberRole {"payer":null,"user":"user-free"}',
    freeEmptyPayload:
      '400 · BAD_REQUEST "memberId: missing key, role: missing key, workspaceId: missing key"',
    spent:
      '200 · answer · handled UpdateWorkspaceMemberRole {"payer":null,"user":"user-spent"}',
    spentEmptyPayload:
      '400 · BAD_REQUEST "memberId: missing key, role: missing key, workspaceId: missing key"',
    rateLimited:
      '200 · answer · handled UpdateWorkspaceMemberRole {"payer":null,"user":"user-paid"}',
    rateLimitedEmptyPayload:
      '400 · BAD_REQUEST "memberId: missing key, role: missing key, workspaceId: missing key"',
    declaredFailure:
      '400 · LOCKED defined "This table needs a password." · handled UpdateWorkspaceMemberRole {"payer":null,"user":"user-paid"}',
    defect:
      '500 · INTERNAL_SERVER_ERROR "An unexpected error occurred" · handled UpdateWorkspaceMemberRole {"payer":null,"user":"user-paid"}',
    authApiError:
      '409 · CONFLICT "They are already a member of this workspace." · handled UpdateWorkspaceMemberRole {"payer":null,"user":"user-paid"}',
    proxy:
      '200 · answer · handled UpdateWorkspaceMemberRole {"payer":null,"user":"user-paid"}',
  },
}
