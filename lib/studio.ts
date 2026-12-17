// Never propagate the viewer's incoming referral, personal text or arbitrary query parameters.
export function studioInvite(
  origin: string,
  ownerCode: string | null,
  task: string | null,
) {
  const url = new URL("/studio", origin);
  if (ownerCode) {
    if (!/^[A-Za-z0-9_-]{4,32}$/.test(ownerCode))
      throw new Error("Invalid invitation");
    url.searchParams.set("ref", ownerCode);
  }
  const publication =
    task && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(task);
  url.searchParams.set(
    "utm_medium",
    publication ? "acquisition_challenge" : "studio",
  );
  url.searchParams.set("utm_campaign", publication ? task : "future10");
  return url.href;
}
