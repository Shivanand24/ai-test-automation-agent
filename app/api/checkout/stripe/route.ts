import { NextResponse } from 'next/server';
import { getStripe } from '@/lib/stripe';
import { getAuthenticatedDbUser } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    const dbUser = await getAuthenticatedDbUser();
    if (!dbUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { priceId, credits = 1000 } = await req.json();

    if (!priceId) {
      return NextResponse.json({ error: 'Missing priceId' }, { status: 400 });
    }

    const fallbackOrigin = req.headers.get('origin') || new URL(req.url).origin || 'http://localhost:3000';
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || fallbackOrigin).replace(/\/+$/, '');
    const parsedCredits = Number.isFinite(Number(credits)) && Number(credits) > 0
      ? Math.floor(Number(credits))
      : 1000;

    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      customer_email: dbUser.email,
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      mode: 'subscription',
      metadata: {
        userId: String(dbUser.id),
        credits: String(parsedCredits),
      },
      success_url: `${appUrl}/workspace?success=true`,
      cancel_url: `${appUrl}/workspace?canceled=true`,
    });

    return NextResponse.json({ sessionId: session.id, url: session.url });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Checkout failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
