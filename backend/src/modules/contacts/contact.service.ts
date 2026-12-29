import prisma from '../../config/db';
import { sendContactInquiryAlert } from '../../services/email.service';
import { CreateContactInput } from './contact.schema';

/**
 * Persists a public contact inquiry in PostgreSQL and triggers an HR/admin
 * email notification asynchronously.
 */
export async function createContactInquiry(input: CreateContactInput) {
  const inquiry = await prisma.contactInquiry.create({
    data: {
      fullName: input.fullName,
      email: input.email,
      phone: input.phone?.trim() || null,
      subject: input.subject,
      message: input.message,
    },
  });

  void sendContactInquiryAlert({
    fullName: inquiry.fullName,
    email: inquiry.email,
    phone: inquiry.phone,
    subject: inquiry.subject,
    message: inquiry.message,
  }).catch((emailErr) => {
    console.error('[Contacts] Failed to send contact inquiry email alert:', emailErr);
  });

  return inquiry;
}
