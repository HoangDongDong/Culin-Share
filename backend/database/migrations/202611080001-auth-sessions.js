module.exports = {
    async up(connection) {
        await connection.query(`CREATE TABLE IF NOT EXISTS auth_sessions (
            id CHAR(32) PRIMARY KEY,
            user_id INT NOT NULL,
            token_hash CHAR(64) NOT NULL,
            credential_hash CHAR(64) NOT NULL,
            remember BOOLEAN NOT NULL,
            rotated_at DATETIME NULL,
            expires_at DATETIME NOT NULL,
            INDEX idx_auth_sessions_expiry (expires_at),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    },
};
