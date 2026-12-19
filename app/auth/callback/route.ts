import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  if (code) {
    try {
      const supabase = await createServerSupabase();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL('/', request.url));
    } catch {
      // Expired codes and network failures should return to a usable login page.
    }
  }
  return NextResponse.redirect(new URL('/login?error=oauth', request.url));
}
