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
    const errObj = error as {
      message?: string;
      cause?: { message?: string; sourceError?: { cause?: { message?: string } } };
    };
    const rootCause =
      errObj?.cause?.sourceError?.cause?.message ||
      errObj?.cause?.message ||
      errObj?.message ||
      'Internal server error';
    return NextResponse.json({ error: rootCause }, { status: 500 });
  }
}
