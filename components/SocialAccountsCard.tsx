"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Copy, ExternalLink, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { getAccessToken } from "@/components/social/socialHelpers";
import { SOCIAL_PLATFORMS, platformOfLinkType, socialPlatform, type SocialPlatform, type SocialProofMethod } from "@/lib/socialAccounts";

type Account = {
  platform: SocialPlatform;
  handle: string;
  url: string;
  visibility: string;
  verifiedAt: string | null;
  proofUrl: string | null;
  proof: SocialProofMethod;
  code: string;
};

type Draft = { platform: SocialPlatform; handle: string };

type LinkLike = { id: string; link_type: string; label: string | null; url: string; verified_at?: string | null };

const TEXT = {
  ru: {
    title: "Мои соцсети",
    empty: "Добавьте свои аккаунты: их увидят на вашей странице, а позже по ним можно будет засчитывать задания на посты.",
    edit: "Изменить",
    add: "Добавить соцсеть",
    handle: "@ник или ссылка на профиль",
    save: "Сохранить",
    cancel: "Отмена",
    saving: "Сохраняю…",
    verified: "Подтверждён",
    confirm: "Подтвердить, что это мой",
    notChecked: "Эту сеть пока нельзя проверить автоматически: аккаунт виден на странице без галочки.",
    post: "Опубликуйте пост с кодом {code} в тексте (можно удалить после проверки) и вставьте ссылку на него.",
    bioTelegram: "Добавьте код {code} в описание канала или профиля t.me/{handle} (или в пост канала и вставьте ссылку на пост).",
    bioYoutube: "Добавьте код {code} в описание канала YouTube, сохраните и нажмите «Проверить».",
    postLink: "Ссылка на пост",
    check: "Проверить",
    checking: "Проверяю…",
    copy: "Копировать код",
    copied: "Скопировано",
    invalid: "Не похоже на ник для: {list}.",
    reasons: {
      need_post_link: "Вставьте ссылку на пост с кодом.",
      bad_link: "Это не ссылка на пост этой сети.",
      not_found: "Пост или профиль не открылся. Он публичный?",
      wrong_account: "Пост опубликован с другого аккаунта.",
      no_code: "Код не найден. Проверьте, что он в тексте, и попробуйте через минуту.",
      unreachable: "Сеть сейчас не ответила, попробуйте позже.",
      unsupported: "Эту сеть пока нельзя проверить автоматически.",
      not_ready: "Проверка включится после обновления базы, аккаунт уже сохранён."
    } as Record<string, string>
  },
  en: {
    title: "My social accounts",
    empty: "Add your accounts: they show on your page, and later posts there can count for tasks.",
    edit: "Edit",
    add: "Add a network",
    handle: "@handle or profile link",
    save: "Save",
    cancel: "Cancel",
    saving: "Saving…",
    verified: "Verified",
    confirm: "Prove it's mine",
    notChecked: "This network can't be checked automatically yet: the account shows on your page without a tick.",
    post: "Publish a post with the code {code} in its text (you can delete it after the check) and paste its link.",
    bioTelegram: "Put the code {code} into the description of t.me/{handle} (or into a channel post and paste its link).",
    bioYoutube: "Put the code {code} into your YouTube channel description, save it and press Check.",
    postLink: "Post link",
    check: "Check",
    checking: "Checking…",
    copy: "Copy code",
    copied: "Copied",
    invalid: "Doesn't look like a handle for: {list}.",
    reasons: {
      need_post_link: "Paste the link to the post with the code.",
      bad_link: "This isn't a post link of this network.",
      not_found: "The post or profile didn't open. Is it public?",
      wrong_account: "The post is from another account.",
      no_code: "Code not found. Make sure it's in the text and try again in a minute.",
      unreachable: "The network didn't answer, try later.",
      unsupported: "This network can't be checked automatically yet.",
      not_ready: "Checks turn on after a database update; the account is saved."
    } as Record<string, string>
  }
};

function fill(text: string, values: Record<string, string>) {
  return text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");
}

/** Text of a profile link chip: "TikTok @name" for a social account, else its label or host. */
export function profileLinkText(link: LinkLike, fallback: (url: string) => string): string {
  const platform = platformOfLinkType(link.link_type);
  if (!platform) return link.label ?? fallback(link.url);
  return `${socialPlatform(platform)!.label} ${link.label ?? ""}`.trim();
}

/** The chips of a profile's links, with a tick on social accounts the server has checked. */
export function ProfileLinkChips({ links, fallback }: { links: LinkLike[]; fallback: (url: string) => string }) {
  if (!links.length) return null;
  return (
    <div className="profile-links">
      {links.map((link) => (
        <a href={link.url} target="_blank" rel="noreferrer" key={link.id}>
          {link.verified_at ? <BadgeCheck size={15} aria-label="verified" /> : <ExternalLink size={15} />}
          {profileLinkText(link, fallback)}
        </a>
      ))}
    </div>
  );
}

async function api(method: "GET" | "PUT" | "POST", body?: unknown) {
  const token = await getAccessToken();
  const response = await fetch("/api/social/profile/accounts", {
    method,
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload: payload as Record<string, any> };
}

/** The owner's block: add accounts by handle or link, then prove each one with a code read from the network. */
export default function SocialAccountsCard({ locale, onChanged }: { locale: string; onChanged?: () => void }) {
  const tx = locale === "ru" ? TEXT.ru : TEXT.en;
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [editing, setEditing] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<SocialPlatform | null>(null);
  const [proofLink, setProofLink] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkMessage, setCheckMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api("GET").then(({ payload }) => {
      if (!cancelled && Array.isArray(payload.accounts)) setAccounts(payload.accounts);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  function startEdit() {
    setDrafts(accounts.length ? accounts.map((account) => ({ platform: account.platform, handle: account.handle })) : [{ platform: "tiktok", handle: "" }]);
    setError(null);
    setEditing(true);
  }

  function addDraft() {
    const used = new Set(drafts.map((draft) => draft.platform));
    const next = SOCIAL_PLATFORMS.find((rule) => !used.has(rule.key));
    if (next) setDrafts((current) => [...current, { platform: next.key, handle: "" }]);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const visibilityOf = new Map(accounts.map((account) => [account.platform, account.visibility]));
      const { status, payload } = await api("PUT", { accounts: drafts.filter((draft) => draft.handle.trim()).map((draft) => ({ ...draft, visibility: visibilityOf.get(draft.platform) ?? "public" })) });
      if (payload.error === "invalid_handle") {
        setError(fill(tx.invalid, { list: (payload.platforms as string[]).map((key) => socialPlatform(key)?.label ?? key).join(", ") }));
        return;
      }
      if (status >= 400 || !Array.isArray(payload.accounts)) throw new Error(payload.error ?? "save failed");
      setAccounts(payload.accounts);
      setEditing(false);
      onChanged?.();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function check(account: Account) {
    setChecking(true);
    setCheckMessage(null);
    try {
      const { payload } = await api("POST", { platform: account.platform, proofLink: proofLink.trim() || undefined });
      if (payload.ok) {
        setAccounts((current) => current.map((item) => item.platform === account.platform ? { ...item, verifiedAt: payload.verifiedAt, proofUrl: payload.proofUrl } : item));
        setOpen(null);
        setProofLink("");
        onChanged?.();
      } else {
        setCheckMessage(tx.reasons[payload.reason ?? payload.error] ?? payload.error ?? tx.reasons.unreachable);
      }
    } catch {
      setCheckMessage(tx.reasons.unreachable);
    } finally {
      setChecking(false);
    }
  }

  function instruction(account: Account) {
    const values = { code: account.code, handle: account.handle };
    if (account.proof === "post") return fill(tx.post, values);
    if (account.platform === "telegram") return fill(tx.bioTelegram, values);
    if (account.platform === "youtube") return fill(tx.bioYoutube, values);
    return tx.notChecked;
  }

  return (
    <section className="public-profile-box social-accounts-card">
      <div className="section-heading-row">
        <span>{tx.title}</span>
        {!editing ? <button className="social-link-button" type="button" onClick={startEdit}>{accounts.length ? <><Pencil size={14} />{tx.edit}</> : <><Plus size={14} />{tx.add}</>}</button> : null}
      </div>

      {!editing && !accounts.length ? <p>{tx.empty}</p> : null}

      {!editing && accounts.length ? (
        <ul className="social-accounts-list">
          {accounts.map((account) => (
            <li key={account.platform}>
              <a href={account.url} target="_blank" rel="noreferrer">
                <strong>{socialPlatform(account.platform)?.label}</strong> @{account.handle}
              </a>
              {account.verifiedAt ? (
                <span className="social-account-verified"><BadgeCheck size={15} />{tx.verified}</span>
              ) : (
                <button className="social-link-button" type="button" onClick={() => { setOpen(open === account.platform ? null : account.platform); setCheckMessage(null); setProofLink(""); setCopied(false); }}>{tx.confirm}</button>
              )}
              {open === account.platform && !account.verifiedAt ? (
                <div className="social-account-proof">
                  <p>{instruction(account)}</p>
                  {account.proof ? (
                    <>
                      <button className="secondary-button" type="button" onClick={() => { void navigator.clipboard?.writeText(account.code).then(() => setCopied(true)).catch(() => undefined); }}>
                        <Copy size={15} />{copied ? tx.copied : `${tx.copy}: ${account.code}`}
                      </button>
                      {account.proof === "post" || account.platform === "telegram" ? (
                        <label className="finance-field"><span>{tx.postLink}</span><input inputMode="url" maxLength={500} value={proofLink} onChange={(event) => setProofLink(event.target.value)} placeholder={account.proof === "post" ? `${socialPlatform(account.platform)?.url(account.handle)}/…` : `https://t.me/${account.handle}/123`} /></label>
                      ) : null}
                      <button className="secondary-button" type="button" disabled={checking} onClick={() => void check(account)}>{checking ? tx.checking : tx.check}</button>
                    </>
                  ) : null}
                  {checkMessage ? <small className="social-accounts-error">{checkMessage}</small> : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {editing ? (
        <form className="social-accounts-editor" onSubmit={(event) => { event.preventDefault(); void save(); }}>
          {drafts.map((draft, index) => (
            <div className="social-account-row" key={index}>
              <select aria-label="network" value={draft.platform} onChange={(event) => setDrafts((current) => current.map((item, i) => i === index ? { ...item, platform: event.target.value as SocialPlatform } : item))}>
                {SOCIAL_PLATFORMS.filter((rule) => rule.key === draft.platform || !drafts.some((other) => other.platform === rule.key)).map((rule) => <option key={rule.key} value={rule.key}>{rule.label}</option>)}
              </select>
              <input aria-label={tx.handle} placeholder={tx.handle} maxLength={200} value={draft.handle} onChange={(event) => setDrafts((current) => current.map((item, i) => i === index ? { ...item, handle: event.target.value } : item))} />
              <button className="social-icon-button" type="button" aria-label="remove" onClick={() => setDrafts((current) => current.filter((_, i) => i !== index))}><Trash2 size={15} /></button>
            </div>
          ))}
          {drafts.length < SOCIAL_PLATFORMS.length ? <button className="social-link-button" type="button" onClick={addDraft}><Plus size={14} />{tx.add}</button> : null}
          {error ? <small className="social-accounts-error">{error}</small> : null}
          <div className="modal-action-row">
            <button className="secondary-button" type="submit" disabled={saving}><Save size={16} />{saving ? tx.saving : tx.save}</button>
            <button className="secondary-button" type="button" disabled={saving} onClick={() => setEditing(false)}><X size={16} />{tx.cancel}</button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
