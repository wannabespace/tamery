import { AiRequestFailed } from '@tamery/shared/errors/ai'
import {
  AiBudgetSpent,
  PaidCallsBusy,
  WeeklyLimitReached,
} from '@tamery/shared/errors/billing'
import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'

export const PaidAiErrors = Schema.Union([
  AiBudgetSpent,
  AiRequestFailed,
  PaidCallsBusy,
  TooManyRequests,
  WeeklyLimitReached,
])
