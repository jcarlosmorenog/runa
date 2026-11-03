// The 6-digit code the sign-in email would carry, from the admin API (no email is sent).
// Inputs from `pnpm e2e:supabase`: EMAIL, SUPABASE_URL, SUPABASE_SECRET_KEY.
const response = http.post(`${SUPABASE_URL}/auth/v1/admin/generate_link`, {
  headers: {
    apikey: SUPABASE_SECRET_KEY,
    Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ type: 'magiclink', email: EMAIL }),
});
output.code = json(response.body).email_otp;
