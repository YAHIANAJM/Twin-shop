# The 4 papers of a sale (Devis, BL, Facture, Reçu)

One client buying from the factory goes through four papers, one after the other. Think of it as one story.

| # | French / Morocco | English | When you make it | Does the client owe money? |
|---|---|---|---|---|
| 1 | **Devis** | Quote / estimate | After the client exists, **before** the deal | No, it is only an offer |
| 2 | **Bon de livraison (BL)** | Delivery note | When the goods **leave** the factory | No |
| 3 | **Facture** | Invoice | **After** delivery | **Yes** |
| 4 | **Reçu / Bon de caisse** | Receipt | Each time the client **pays** | It **proves** a payment |

## The story, for a child

Karim owns a shop and wants shirts from the factory.

1. **Devis**: Karim asks "how much for 10 shirts?". The factory writes: *10 shirts x 50 = 500. Do you agree?*
   Nothing is owed yet. It is just a promise on paper. Many regular clients skip this step, so it is optional.
2. **Bon de livraison (BL)**: the shirts leave the factory. The paper says: *today at 9:30 I gave Karim 10 shirts.*
   It proves what was handed over. It is not a request for money.
3. **Facture (invoice)**: the factory writes: *Karim, you now owe me 500.*
   It is a separate paper, made after the delivery. One invoice can cover one delivery or a whole week of deliveries.
4. **Reçu (receipt)**: Karim pays 200 now. The factory gives a receipt: *received 200.*
   When he pays the other 300, he gets a second receipt. Each payment has its own receipt.

## Questions that come up

- **When do we make the devis? When adding the client?**
  No. Adding a client only writes their name in the book. The devis comes later, when the client asks for a price.
- **Does the delivery hold the invoice?**
  No. The invoice is its own paper, made after one or more deliveries.
- **What if the client pays on the spot (cash)?**
  You still make the invoice, then the receipt straight after. The invoice is marked **Paid** immediately.
- **Where does the ticket from a payment go?**
  On the **payment** (the receipt, or a photo of the check or card slip). Not on the invoice.
- **What does "Outstanding" mean on a client?**
  All the client's invoices minus all their payments = what they still owe.

## What the app has today

| Paper | In the app | Status |
|---|---|---|
| Devis | not built | optional, could be added as a "Quotes" page and tab |
| BL | **Deliveries** page and the client's Deliveries tab | saved in the database |
| Facture | **Invoices** page and the client's Invoices tab | still demo data (not in the database yet) |
| Reçu | **Payments** page and the client's Payments tab (opens the printed receipt) | still demo data (not in the database yet) |

## Next steps (agreed in principle)

1. Move Invoices and Payments to the database.
2. Weekly statement per client: every day's deliveries with quantity, time and price, the week's total, what was paid and what is still owed, with export to PDF / Excel / Word.
3. History: search by client, week or date range.
4. Optional: add Devis (Quotes).
