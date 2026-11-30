import { env } from 'cloudflare:workers';
import { site } from '../site.config';

export type ContactFields = { name: string; email: string; message: string };
export type ContactErrors = Partial<Record<keyof ContactFields | 'form', string>>;

export function readContactForm(form: FormData): ContactFields {
  const text = (name: string) => String(form.get(name) ?? '').trim();
  return { name: text('name'), email: text('email'), message: text('message') };
}

export function validateContact(fields: ContactFields): ContactErrors {
  const errors: ContactErrors = {};
  if (!fields.name) errors.name = 'Enter your name.';
  else if (fields.name.length > 200) errors.name = 'Name must be 200 characters or fewer.';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email) || fields.email.length > 320) {
    errors.email = 'Enter a valid email address.';
  }

  if (!fields.message) errors.message = 'Enter a message.';
  else if (fields.message.length > 5000) errors.message = 'Message must be 5,000 characters or fewer.';
  return errors;
}

/** Ask Cloudflare whether the Turnstile token from the form is genuine. */
export async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  if (!token) return false;
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    // The secret key is a Worker secret in staging and production.
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY ?? '', response: token, remoteip: ip }),
  });
  const result = await response.json<{ success: boolean }>();
  return result.success;
}

/** Email the submission to Eric. Throws if sending fails. */
export async function sendContactEmail(fields: ContactFields): Promise<void> {
  // Eric's personal address is a Worker secret, so it stays out of the repo.
  const to = env.CONTACT_TO_EMAIL;
  if (!to) throw new Error('CONTACT_TO_EMAIL is not set');

  await env.EMAIL.send({
    from: { email: site.fromEmail, name: site.name },
    to,
    replyTo: fields.email,
    subject: `Website contact from ${fields.name}`,
    text: `Name: ${fields.name}\nEmail: ${fields.email}\n\n${fields.message}\n`,
  });
}
