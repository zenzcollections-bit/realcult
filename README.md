
# REELCULT – Limited Cinema Streetwear Store

Full-stack store: **Node.js + Express** backend (JSON-file database) and a static HTML/CSS/JS frontend.

## Run in VS Code
1. Install Node.js 18+ → open this folder in VS Code → open the terminal.
2. `npm install`
3. `npm start`  (or `npm run dev` for auto-restart)
4. Store: http://localhost:3000   Admin: http://localhost:3000/admin.html

Default admin password is `admin123`. **Change it before going live** by setting environment variables:
`ADMIN_PASSWORD=yourStrongPassword  SECRET=long-random-string`
(PowerShell: `$env:ADMIN_PASSWORD="..."; npm start`)

## Add your UPI ID (payments)
1. Copy `.env.example` to `.env` and put your real UPI ID in `UPI_ID` (e.g. `9876543210@okbank`), your shop name in `UPI_NAME`, and a strong `ADMIN_PASSWORD`.
2. Restart the server. Checkout now shows a QR code (amount pre-filled) and a "Pay with UPI app" button.
3. The customer pays, then enters the UTR / transaction ID. The order arrives in Admin as **Awaiting verification**.
4. Check your bank/UPI app for the payment, then set the order's payment status to **Paid** and ship.
On a hosting service, add the same values as environment variables instead of using `.env`. Never upload `.env` to GitHub.

## Images
- Product images are in `public/img/` (`p1-1.svg`, `p1-2.svg`, `p1-3.svg` = product 1, views 1 to 3). Page backgrounds are `bg-hero`, `bg-shop`, `bg-story`, `bg-footer` and `bg-admin`.
- To use real photos: log in at `/admin.html`, choose up to three JPG/PNG/WebP files (5 MB each), click **Upload images**, then add the product. Uploaded files are stored in `public/img/`. You can also drop files into `public/img/` manually and enter their paths in the image field, or edit the `images` list in `data/db.json`.
- Parallax: sections with class `px` use a fixed background. Change the picture in the section's `style="background-image:url(...)"`.

## Catalogue
The store ships with 62 products (12 starters + 50 more from `catalog.json`). Starter data is added to `data/db.json` automatically on first run, including for older databases. Edit prices and stock in Admin.

## Structure
- `server.js` – API: products, orders (stock + price validated on the server), admin login (signed token)
- `public/index.html` – storefront (edit design/colours here; CSS variables at the top)
- `public/admin.html` – admin dashboard: add/edit/delete products, edition sizes, order status
- `data/db.json` – created automatically on first run (products + orders)

## Go live (example: Render.com or Railway)
1. Push this folder to GitHub.
2. Create a new **Web Service** → build `npm install`, start `npm start`.
3. Add env vars `ADMIN_PASSWORD` and `SECRET`.
4. Attach a **persistent disk** mounted at `/data` folder (otherwise orders reset on redeploy), or move to MongoDB/Postgres.
5. Add your domain and HTTPS in the host settings.

## Next steps
- Online payments: add Razorpay (create order on the server, verify signature in `POST /api/orders`).
- Real product photos: put images in `public/img/` and show them in `art()` in `index.html`.
- Order emails: add Nodemailer or Resend after an order is saved.
