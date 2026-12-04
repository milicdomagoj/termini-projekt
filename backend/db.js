const mysql = require('mysql2');

const pool = mysql.createPool({
    // podaci za spajanje čitaju se iz .env datoteke (ne spremaju se u git)
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'sisanje',
    // Dopušta preuzimanje RSA ključa MySQL servera bez TLS-a.
    // Sigurno samo za lokalni razvoj (localhost); na produkciji koristiti TLS.
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true'
});

module.exports = pool.promise();