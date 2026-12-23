# Issuing electronic invoices (DTE) to studios

Every payment a Salvadoran studio makes to RitmoPass needs a DTE. **Nothing issues them yet:** no
provider has been chosen and it depends on RitmoPass's own registration with Hacienda (backlog 007).
The app already asks for the invoice details before the first payment and keeps a copy with each
payment. Until a provider is connected, issue them by hand from here.

What kind of document, how IVA is shown, and whether an upgrade's "test period" difference goes on the
current or the next invoice must be confirmed by an accountant first.

## 1. Payments waiting for a DTE
Supabase dashboard → SQL editor, or the production database:

```sql
select p.id, t.name as studio, p.paid_at, p.amount, p.plan, p.billing_interval,
       p.test_period_amount, p.transaction_id, p.billing_details
from public.wompi_payment p
join public.tenant t on t.id = p.tenant_id
where p.paid_at is not null and p.dte_number is null
order by p.paid_at;
```

`billing_details` is who it's made out to, as it was when they paid:
- `document_type`: `factura` (final consumer) or `credito_fiscal` (needs `nrc` and `activity`)
- `legal_name`, `tax_id` (DUI or NIT), `address`, `email`

It's empty for payments made before migration 030: ask the studio.

## 2. Record it
After issuing it and sending it to `billing_details.email`:

```sql
update public.wompi_payment set dte_number = '<número de control>', dte_issued_at = now()
where id = '<id>' and dte_number is null;
```

The studio sees the number in Settings → Membership, next to the payment.
