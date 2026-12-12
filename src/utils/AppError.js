// Throw this for an expected failure (bad input, not found, not connected).
// errorHandler turns it into a JSON response, like a Laravel HttpException.
export class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}