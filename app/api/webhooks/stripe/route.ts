import { NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { getStripe } from '@/lib/stripe';
import { db } from '@/db';
import { users } from '@/db/schema';

export async function POST(req: Request) {
  const body = await req.text();
  const sig = req.headers.get('stripe-signature') || '';

  let event;

  try {
    const stripe = getStripe();
    event = stripe.webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET || ''
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: `Webhook Error: ${message}` }, { status: 400 });
  }

  // Handle the event
  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      const creditsToAdd = Number.isFinite(Number(session.metadata?.credits))
        ? Math.max(0, Math.floor(Number(session.metadata?.credits)))
        : 1000;

      const metadataUserId = Number(session.metadata?.userId);
      const customerEmail = session.customer_details?.email || session.customer_email;

      if (creditsToAdd > 0) {
        if (Number.isFinite(metadataUserId)) {
          await db
            .update(users)
            .set({ credits: sql`${users.credits} + ${creditsToAdd}` })
            .where(eq(users.id, metadataUserId));
        } else if (customerEmail) {
          await db
            .update(users)
            .set({ credits: sql`${users.credits} + ${creditsToAdd}` })
            .where(eq(users.email, customerEmail));
        }
      }
      break;
    }
    default:
      console.log(`Unhandled event type ${event.type}`);
  }

  return NextResponse.json({ received: true });
}
