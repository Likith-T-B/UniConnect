# UniConnect - corrected project

## Files
- `index.html` and `app.js`: frontend
- `server.js`: Express server and CORS
- `routes.js`: REST API routes
- `models.js`: MongoDB/Mongoose models
- `package.json`: dependencies and commands
- `.env.example`: environment variable template

## Setup
1. Copy these files into your existing `FSD_18` folder, replacing the matching source files.
2. Keep your existing `node_modules` folder and `package-lock.json`.
3. Create a file named `.env` in the project root (same folder as `server.js`).
4. Add:
   ```
   PORT=5000
   MONGODB_URI=mongodb://127.0.0.1:27017/uniconnect
   JWT_SECRET=PASTE_A_NEW_RANDOM_SECRET_HERE
   ```
5. Generate a new secret in PowerShell:
   ```
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Paste the generated value after `JWT_SECRET=`.
6. Make sure MongoDB is running.
7. In VS Code terminal:
   ```
   npm install
   npm start
   ```
8. Open `http://localhost:5000` in Chrome. This serves the frontend and avoids needing Live Server.
   You may alternatively open `index.html` with Live Server; the frontend is configured to call `http://localhost:5000/api`.

## Important
- Do not run `node app.js`. `app.js` runs in the browser.
- Run `node server.js` or `npm start` for the backend.
- Never share or upload `.env`; add it to `.gitignore`.
- The first organizer account can be created from Register by selecting Organizer.
