import { AiRequestFailed } from '@tamery/shared/errors/ai'
import {
  AiBudgetSpent,
  PaidCallsBusy,
  WeeklyLimitReached,
} from '@tamery/shared/errors/billing'
import { Schema } from 'effect'

export const PaidAiErrors = Schema.Union([
  AiBudgetSpent,
  AiRequestFailed,
  PaidCallsBusy,
  WeeklyLimitReached,
])
