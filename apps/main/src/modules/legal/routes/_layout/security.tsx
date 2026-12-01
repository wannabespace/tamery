import { createFileRoute } from '@tanstack/react-router'

import { seo } from '~/utils/seo'

import securityContent from '../../content/security.md?raw'
import { LegalDocument } from '../../legal-document'

const Security = () => (
  <LegalDocument
    title="Security"
    updatedAt="December 1, 2026"
    content={securityContent}
  />
)

export const Route = createFileRoute('/_layout/security')({
  component: Security,
  head: () =>
    seo({
      title: 'Security - Tamery',
      description:
        'How Tamery protects your connections, queries, AI chats and account, and how to report a vulnerability.',
      path: '/security',
    }),
})
