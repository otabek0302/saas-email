# PromptLab — Trial Group Instructions

## 1. 3-Day Trial
- On signup, every new user gets 3 days of full Pro access. No credit card.
- Show a countdown banner: *"Trial ends in X days — Choose a plan."*
- After 3 days, auto-downgrade to Free. Keep all user data.
- Send 3 emails: welcome (day 1), feature tip (day 2), "trial ends today" (day 3).

## 2. Plans Page (`/billing`)
Same look as the Claude.ai page in the screenshot — title, Monthly/Yearly toggle, cards in a row. But **4 cards instead of 2**:

| Plan | Price | CTA |
|---|---|---|
| **Free** | €0 | Current plan |
| **Pro** | €15/mo | Upgrade |
| **Enterprise** | €99/user/mo | Upgrade |
| **Custom** | Contact sales | Talk to sales |

Each card has: icon, name, one-line description, price, button, short feature list.
On mobile: stack vertically. On tablet: 2x2 grid.

## 3. Connect Mailbox
Same flow as Attio / Reevo / Spiro: **Settings → Integrations → Email**.

Support these providers:
- **Gmail** (OAuth, read-only)
- **Microsoft 365** (OAuth, read-only)
- **IMAP** (advanced, for other providers)

After connect: show status (*"Connected as user@example.com"*) and an option to backfill the last 30 / 90 / 180 days.

## 4. Extracted Data Page (`/inbox/extracted`)
A table where every supplier email is parsed by AI and the values appear as rows. Default sort: newest first.

**Columns:**
- Status (needs review / confirmed)
- Date received
- Supplier
- Product / SKU
- Quantity
- Unit price
- Total
- Currency
- Delivery type (Incoterm: FOB, CIF, EXW, DDP…)
- Lead time
- Payment terms (e.g. 30% advance, 70% on BL)
- Payment method (T/T, SWIFT, LC…)
- Attachments
- Confidence score

**Features:**
- Filter by supplier, status, date.
- Click row → side panel with source email and editable fields.
- Bulk: Confirm / Reject / Re-parse.
- Export CSV / XLSX.
- Empty state prompts the user to connect a mailbox.

---

## Open questions
- Final prices for Pro and Enterprise?
- Custom CTA → Calendly or `mailto:sales@trypromptlab.com`?
- Extend trial to 7 days if user connects a mailbox? (Recommended.)
