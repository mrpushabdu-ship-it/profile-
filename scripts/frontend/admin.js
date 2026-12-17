import { requestPortfolioApi } from "./api-client.js";

const adminLoginForm = document.querySelector("#adminLoginForm");
const adminPassword = document.querySelector("#adminPassword");
const passwordToggle = document.querySelector("#passwordToggle");
const adminInbox = document.querySelector("#adminInbox");
const adminStatus = document.querySelector("#adminStatus");
const messageList = document.querySelector("#messageList");
const inboxCount = document.querySelector("#inboxCount");
const inboxSummary = document.querySelector("#inboxSummary");
const messageSearch = document.querySelector("#messageSearch");
const messageFilter = document.querySelector("#messageFilter");
const previousPageButton = document.querySelector("#previousPage");
const nextPageButton = document.querySelector("#nextPage");
const pageSummary = document.querySelector("#pageSummary");
let currentInboxPage = 1;
let currentInboxPageCount = 1;
let inboxSearchTimer;

function showInbox(authenticated) {
  adminLoginForm.hidden = authenticated;
  adminInbox.hidden = !authenticated;
}

function handleUnauthorized(error) {
  if (error.status !== 401) return;
  messageList.replaceChildren();
  showInbox(false);
  adminStatus.textContent = error.message;
}

async function loadMessages(page = currentInboxPage) {
  inboxSummary.textContent = "Loading messages...";
  try {
    const params = new URLSearchParams({
      page: String(page),
      q: messageSearch.value.trim(),
      status: messageFilter.value
    });
    const result = await requestPortfolioApi(`messages?${params.toString()}`);
    if (
      !Array.isArray(result.messages)
      || !Number.isInteger(result.total)
      || !Number.isInteger(result.unreadCount)
      || !Number.isInteger(result.page)
      || !Number.isInteger(result.pageCount)
    ) {
      throw new Error("The inbox response is incomplete.");
    }

    currentInboxPage = result.page;
    currentInboxPageCount = result.pageCount;
    inboxCount.textContent = `${result.total} saved · ${result.unreadCount} unread`;
    inboxSummary.textContent = result.total
      ? `Showing ${result.messages.length} of ${result.total} matching messages.`
      : "No messages match this search.";
    pageSummary.textContent = `Page ${currentInboxPage} of ${currentInboxPageCount}`;
    previousPageButton.disabled = currentInboxPage <= 1;
    nextPageButton.disabled = currentInboxPage >= currentInboxPageCount;
    messageList.replaceChildren();

    if (result.messages.length === 0) {
      const emptyState = document.createElement("p");
      emptyState.className = "message-empty";
      emptyState.textContent = result.total ? "No messages on this page." : "No saved messages found.";
      messageList.append(emptyState);
      return;
    }

    const dateFormatter = new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Africa/Kigali",
      hourCycle: "h23"
    });

    for (const message of result.messages) {
      const card = document.createElement("article");
      card.className = `message-card ${message.isRead ? "is-read" : "is-unread"}`;

      const heading = document.createElement("div");
      heading.className = "message-card-heading";

      const titleArea = document.createElement("div");
      const subject = document.createElement("h3");
      subject.className = "message-subject";
      subject.textContent = message.subject;
      const badge = document.createElement("span");
      badge.className = "message-badge";
      badge.textContent = message.isRead ? "Read" : "Unread";
      titleArea.append(subject, badge);

      const actions = document.createElement("div");
      actions.className = "message-card-actions";
      const statusButton = document.createElement("button");
      statusButton.className = "message-state";
      statusButton.type = "button";
      statusButton.textContent = message.isRead ? "Mark unread" : "Mark read";
      statusButton.addEventListener("click", () => setMessageReadStatus(message.id, !message.isRead));
      const deleteButton = document.createElement("button");
      deleteButton.className = "delete-message";
      deleteButton.type = "button";
      deleteButton.textContent = "Delete";
      deleteButton.addEventListener("click", () => deleteMessage(message.id));
      actions.append(statusButton, deleteButton);
      heading.append(titleArea, actions);

      const sender = document.createElement("p");
      sender.className = "message-sender";
      const name = document.createElement("strong");
      name.textContent = message.name;
      const email = document.createElement("a");
      email.href = `mailto:${encodeURIComponent(message.email)}`;
      email.textContent = message.email;
      sender.append(name, document.createTextNode(" · "), email);

      const sentAt = document.createElement("time");
      const date = new Date(message.createdAt);
      sentAt.dateTime = date.toISOString();
      sentAt.textContent = dateFormatter.format(date);

      const details = document.createElement("details");
      details.className = "message-details";
      const detailsSummary = document.createElement("summary");
      detailsSummary.textContent = "View complete message";
      const content = document.createElement("p");
      content.className = "message-card-body";
      content.textContent = message.message;
      details.append(detailsSummary, content);

      card.append(heading, sender, sentAt, details);
      messageList.append(card);
    }
  } catch (error) {
    inboxSummary.textContent = error.message;
    handleUnauthorized(error);
  }
}

async function checkAdminSession() {
  adminStatus.textContent = "Checking inbox access...";
  try {
    const result = await requestPortfolioApi("admin-auth");
    showInbox(result.authenticated);
    adminStatus.textContent = result.authenticated ? "" : "Sign in to view saved messages.";
    if (result.authenticated) await loadMessages(1);
  } catch (error) {
    showInbox(false);
    adminStatus.textContent = error.message;
  }
}

adminLoginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = new FormData(adminLoginForm).get("password");
  adminStatus.textContent = "Signing in...";
  try {
    await requestPortfolioApi("admin-auth", {
      method: "POST",
      body: JSON.stringify({ password })
    });
    adminLoginForm.reset();
    adminStatus.textContent = "";
    showInbox(true);
    currentInboxPage = 1;
    await loadMessages(1);
  } catch (error) {
    adminStatus.textContent = error.message;
  }
});

function setPasswordVisibility(visible) {
  adminPassword.type = visible ? "text" : "password";
  passwordToggle.classList.toggle("is-visible", visible);
  passwordToggle.setAttribute("aria-pressed", String(visible));
  passwordToggle.setAttribute("aria-label", `${visible ? "Hide" : "Show"} admin password`);
}

passwordToggle.addEventListener("click", () => {
  setPasswordVisibility(adminPassword.type === "password");
});
adminLoginForm.addEventListener("reset", () => setPasswordVisibility(false));

async function deleteMessage(id) {
  if (!window.confirm("Permanently delete this saved message?")) return;
  inboxSummary.textContent = "Deleting message...";
  try {
    await requestPortfolioApi("messages", {
      method: "DELETE",
      body: JSON.stringify({ id })
    });
    await loadMessages(currentInboxPage);
  } catch (error) {
    inboxSummary.textContent = error.message;
    handleUnauthorized(error);
  }
}

async function setMessageReadStatus(id, isRead) {
  inboxSummary.textContent = "Updating message...";
  try {
    await requestPortfolioApi("messages", {
      method: "PATCH",
      body: JSON.stringify({ id, isRead })
    });
    await loadMessages(currentInboxPage);
  } catch (error) {
    inboxSummary.textContent = error.message;
    handleUnauthorized(error);
  }
}

messageSearch.addEventListener("input", () => {
  clearTimeout(inboxSearchTimer);
  inboxSearchTimer = setTimeout(() => {
    currentInboxPage = 1;
    loadMessages(1);
  }, 250);
});

messageFilter.addEventListener("change", () => {
  currentInboxPage = 1;
  loadMessages(1);
});

previousPageButton.addEventListener("click", () => {
  if (currentInboxPage > 1) loadMessages(currentInboxPage - 1);
});

nextPageButton.addEventListener("click", () => {
  if (currentInboxPage < currentInboxPageCount) loadMessages(currentInboxPage + 1);
});

document.querySelector("#adminLogout").addEventListener("click", async () => {
  try {
    await requestPortfolioApi("admin-auth", { method: "DELETE" });
    showInbox(false);
    adminLoginForm.reset();
    messageList.replaceChildren();
    inboxCount.textContent = "Saved messages";
    inboxSummary.textContent = "";
    adminStatus.textContent = "Signed out.";
  } catch (error) {
    adminStatus.textContent = error.message;
  }
});

checkAdminSession();
