# Ticket Tracker

Helpdesk app for ACS-3909 final project. Users make tickets (IT, facilities, field maintenance) and staff manage them. Updates show up live with websockets.

## How to run

1. `npm install`
2. copy `.env.example` to `.env` and put your MongoDB Atlas link in `MONGODB_URI`
3. `npm run seed` (adds test users + 32 tickets, deletes old data)
4. `npm start` and go to http://localhost:3000

Logins:
- staff: `staff` / `staff123`
- user: `alice` / `password123`

To see the live updates, log in as staff in one browser and alice in another (or incognito).

## Requirements

| Requirement | Where |
|---|---|
| 404 / 500 pages | bottom of `server.js`, `views/404.njk`, `views/500.njk` |
| Static files | `public/` |
| Route params / querystring | `/tickets/:number`, `/tickets?status=open&q=wifi&page=2` |
| Forms + body parser | login, register, new ticket, comments, status |
| Upload / download | ticket attachment (multer), download attachment, CSV export |
| AJAX + websocket | `public/js/dashboard.js`, `public/js/ticket.js`, `/live` in `server.js` + `live.js` |
| Nunjucks | `extends`, `include`, macros (`views/macros.njk`), if/for |
| MongoDB | models in `models/` |
| Validation | mongoose schemas in `models/User.js` and `models/Ticket.js` |
| Sessions | express-session + connect-mongo |
| Auth | bcrypt hashed passwords, user and staff roles |
| Extra session stuff | recently viewed tickets, view count, dark mode, flash messages |
| Extra | overdue tickets alert staff, staff dashboard, attachments on Backblaze B2 |

## Backblaze B2 (optional)

Attachments are saved in a private B2 bucket because Render deletes local files when it redeploys. Make a bucket + app key in Backblaze and put the values in `.env` (`B2_ENDPOINT`, `B2_BUCKET`, `B2_KEY_ID`, `B2_APP_KEY`). If you leave them empty it just saves to `uploads/`.

## HTTPS (optional, week 12)

```
openssl req -x509 -sha256 -nodes -days 365 -newkey rsa:2048 -keyout certs/privateKey.key -out certs/certificate.crt
```
then add `HTTPS=true` to `.env`.
