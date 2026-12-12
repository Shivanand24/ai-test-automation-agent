import { NextResponse } from 'next/server';
import { getAuthenticatedDbUser } from '@/lib/auth';

export async function POST() {
  try {
    const dbUser = await getAuthenticatedDbUser();

    if (!dbUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    return NextResponse.json(dbUser);
  } catch (error: unknown) {
    console.error('Error in /api/users:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
