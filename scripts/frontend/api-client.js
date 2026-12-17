const API_BASE_URL = "/.netlify/functions";

export async function requestPortfolioApi(endpoint, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/${endpoint}`, {
      credentials: "same-origin",
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });
  } catch {
    throw new Error("The message service could not be reached. Please try again later.");
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("The message service returned an unreadable response.");
  }
  if (!response.ok) {
    const error = new Error(result.message || "The request could not be completed.");
    error.status = response.status;
    throw error;
  }
  return result;
}
