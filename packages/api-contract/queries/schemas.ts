import { Schema } from 'effect'

export const SavedQuery = Schema.Struct({
  connectionResourceId: Schema.String,
  createdAt: Schema.Date,
  id: Schema.String,
  name: Schema.String,
  query: Schema.String,
  updatedAt: Schema.Date,
  userId: Schema.String,
})
