# PromptLab — Fields to Extract from Supplier Emails

The AI parser should pull these fields from each incoming supplier email (body + attachments like PDF quotes or proforma invoices).

| # | Field | Description | Example | Where to find it |
|---|---|---|---|---|
| 1 | **Supplier name** | Company sending the quote | *Zhejiang Plastic Co. Ltd* | Email signature, header, letterhead |
| 2 | **Supplier email** | Reply-to address | sales@zjplastic.com | Email `From` header |
| 3 | **Contact person** | Salesperson name | *Lisa Wang* | Signature |
| 4 | **Product name** | Item being offered | *ABS plastic pellets, natural* | Subject, body, PDF |
| 5 | **SKU / Model** | Product code | *ABS-757* | Body or PDF table |
| 6 | **Specification** | Grade, color, size, etc. | *MFI 20, natural color* | Body or PDF |
| 7 | **Quantity** | Amount offered | *5,000* | Body or PDF |
| 8 | **Unit** | kg, pcs, tons, m³, etc. | *kg* | Body or PDF |
| 9 | **Unit price** | Price per unit | *1.20* | Body or PDF table |
| 10 | **Total amount** | Quantity × unit price | *6,000.00* | PDF total line |
| 11 | **Currency** | ISO code | *USD, EUR, CNY, RUB* | "$", "€", "USD" |
| 12 | **Incoterm / Delivery type** | Trade term | *FOB, CIF, EXW, DDP, CFR* | Body or PDF |
| 13 | **Port / Delivery location** | Named place after Incoterm | *CIF Tashkent, FOB Shanghai* | After Incoterm |
| 14 | **Lead time** | Production / shipping time | *25 days after deposit* | Body |
| 15 | **Delivery date** | Specific ETA if given | *15 June 2026* | Body or PDF |
| 16 | **MOQ** | Minimum order quantity | *1,000 kg* | Body or PDF |
| 17 | **Payment terms** | Schedule / split | *30% advance, 70% against BL* | Body or PDF |
| 18 | **Payment method** | How to pay | *T/T, SWIFT, LC at sight, USDT, escrow* | Body or PDF |
| 19 | **Bank details** | Beneficiary, IBAN, SWIFT | *Bank of China, SWIFT BKCHCNBJ* | PDF footer |
| 20 | **Validity** | Quote expiry | *Valid until 30 June 2026* | Body or PDF |
| 21 | **Packaging** | How it's packed | *25 kg PP bags on pallets* | Body or PDF |
| 22 | **Country of origin** | Where it's made | *China* | Body or PDF |
| 23 | **HS code** | Customs code | *3903.30* | PDF |
| 24 | **Certifications** | Compliance docs | *RoHS, REACH, ISO 9001* | Body or PDF |
| 25 | **Warranty** | Guarantee period | *12 months* | Body or PDF |
| 26 | **Discount** | Volume discount offered | *3% if order > 10,000 kg* | Body |
| 27 | **Notes / Remarks** | Anything else relevant | *Sample available on request* | Body |
| 28 | **Attachments** | File list | *quote_zj_2026.pdf, spec.xlsx* | Email attachments |
| 29 | **Confidence** | Parser's certainty (0–100) | *87* | Calculated by AI |
| 30 | **Status** | Workflow state | *needs_review / confirmed / rejected* | Set by user |

---

## Notes for the parser
- Every field returns `{value, confidence}`. If the field isn't present, leave it `null` — don't guess.
- Normalize currencies to ISO 4217 (USD not "$"), units to a fixed list (kg, ton, pcs, m, m², m³, l), and Incoterms to uppercase abbreviations.
- Dates → ISO 8601 (`2026-06-15`).
- If the email contains multiple line items, return an array of offers — one row per line item.
