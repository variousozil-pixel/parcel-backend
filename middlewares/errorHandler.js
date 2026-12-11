// middlewares/errorHandler.js
// Error-handling middleware has FOUR parameters (err, req, res, next) - that is how
// Express knows it is the error handler. It must be added LAST in index.js.
//
// Lecture 8: "Never send stack traces or SQL to the client."
// We log the details on the server and send the user a short, safe message.

// 404 for any URL that no route matched.
const notFound = (req, res) => {
    res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
    // Body was not valid JSON (e.g. a missing quote in Postman)
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ message: 'Request body is not valid JSON' });
    }
    // Body was bigger than the limit set in express.json()
    if (err.type === 'entity.too.large') {
        return res.status(413).json({ message: 'Request body is too large' });
    }

    console.error('Unexpected error:', err.code || '', err.message);
    return res.status(500).json({ message: 'Something went wrong on the server' });
};

module.exports = { notFound, errorHandler };
