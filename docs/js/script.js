// Sanele Hlatshwayo Portfolio — interactive behaviour
"use strict";

document.getElementById("year").textContent = new Date().getFullYear();

// Mobile navigation
const menuToggle = document.getElementById("menuToggle");
const navLinks = document.getElementById("navLinks");

menuToggle.addEventListener("click", () => {
  const isOpen = navLinks.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(isOpen));
});

navLinks.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    navLinks.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
  });
});

// AI Scope Finder scenarios
const scenarios = {
  quotes: {
    tag: "Recommended Starting Point",
    title: "Human-in-the-Loop Quotation Follow-Up System",
    desc: "Start with a lightweight tracking database paired with a deterministic rules engine that flags overdue quotes and lets AI draft polite, context-aware follow-up messages for your one-click approval.",
    bullets: [
      "Zero autonomous spamming—every message requires your approval first.",
      "Built with Python rules so eligibility, dates, and duplicates stay 100% accurate.",
      "Ideal for plumbing, electrical, and local service businesses."
    ],
    topic: "AI Workflow & Quotation Follow-Up"
  },
  reporting: {
    tag: "Recommended Starting Point",
    title: "Power BI & SQL Operational Dashboard",
    desc: "Consolidate your Excel sheets and recurring operational data into a clean Power BI or Tableau model so you can track revenue, costs, and performance in minutes instead of hours.",
    bullets: [
      "Clean data transformation pipeline (ETL) so you stop copy-pasting spreadsheets.",
      "Custom DAX measures built around the KPIs you actually check.",
      "Clear executive views you can refresh on demand."
    ],
    topic: "Power BI / Data Reporting"
  },
  admin: {
    tag: "Recommended Starting Point",
    title: "Practical AI Admin & Copilot Workflow",
    desc: "Map your recurring weekly admin—meeting notes, action tracking, and routine client emails—and set up structured Generative AI templates and guardrails your team can trust.",
    bullets: [
      "Focuses on high-frequency tasks that save hours every week.",
      "Uses Microsoft Azure AI, Copilot, and structured prompts safely.",
      "Includes simple team guidelines so adoption sticks."
    ],
    topic: "AI Admin & Process Automation"
  },
  web: {
    tag: "Recommended Starting Point",
    title: "Focused Business Website or Software MVP",
    desc: "Move from concept to a clean, responsive website or lightweight Python/FastAPI prototype designed to validate your offer with real customers quickly.",
    bullets: [
      "Structured discovery first so messaging speaks directly to your ideal customer.",
      "Clean, fast HTML/CSS/JavaScript or Python backend architecture.",
      "Delivered incrementally so you can review and guide every change."
    ],
    topic: "Custom Software / Website Prototype"
  }
};

const finderButtons = document.querySelectorAll(".finder-btn");
const resultTag = document.getElementById("resultTag");
const resultTitle = document.getElementById("resultTitle");
const resultDesc = document.getElementById("resultDesc");
const resultBullets = document.getElementById("resultBullets");
const finderCta = document.getElementById("finderCta");
const topicSelect = document.getElementById("topic");

let activeTopic = scenarios.quotes.topic;

finderButtons.forEach((button) => {
  button.addEventListener("click", () => {
    finderButtons.forEach((item) => {
      item.classList.remove("active");
      item.setAttribute("aria-selected", "false");
    });

    button.classList.add("active");
    button.setAttribute("aria-selected", "true");

    const scenario = scenarios[button.getAttribute("data-scenario")];
    if (!scenario) return;

    resultTag.textContent = scenario.tag;
    resultTitle.textContent = scenario.title;
    resultDesc.textContent = scenario.desc;

    // Build elements with textContent rather than injecting HTML.
    resultBullets.replaceChildren();
    scenario.bullets.forEach((bullet) => {
      const item = document.createElement("li");
      const arrow = document.createElement("span");
      arrow.textContent = "→";
      item.append(arrow, document.createTextNode(` ${bullet}`));
      resultBullets.appendChild(item);
    });

    activeTopic = scenario.topic;
  });
});

finderCta.addEventListener("click", () => {
  topicSelect.value = activeTopic;
});

// Certification filters
const filterTabs = document.querySelectorAll(".filter-tab");
const certItems = document.querySelectorAll(".cert-item");

filterTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    filterTabs.forEach((item) => item.classList.remove("active"));
    tab.classList.add("active");

    const filter = tab.getAttribute("data-filter");
    certItems.forEach((item) => {
      const category = item.getAttribute("data-category");
      item.style.display = filter === "all" || filter === category ? "flex" : "none";
    });
  });
});

// Contact form helpers
const contactForm = document.getElementById("contactForm");
const copyInquiryBtn = document.getElementById("copyInquiryBtn");
const formFeedback = document.getElementById("formFeedback");

function buildInquiryText() {
  const name = document.getElementById("name").value.trim();
  const business = document.getElementById("business").value.trim() || "Not specified";
  const email = document.getElementById("email").value.trim();
  const topic = document.getElementById("topic").value;
  const message = document.getElementById("message").value.trim();

  return {
    subject: `AI Consultation Inquiry: ${topic} (${name})`,
    body: `Name: ${name}\nBusiness: ${business}\nEmail: ${email}\nArea of Interest: ${topic}\n\nDetails:\n${message}`
  };
}

contactForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!contactForm.reportValidity()) return;

  const { subject, body } = buildInquiryText();
  const mailtoUrl = `mailto:sanelehlatshwayo43@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  window.location.href = mailtoUrl;
  formFeedback.textContent = "Opening your email app with your inquiry pre-filled. You can also copy the message using the button above.";
});

copyInquiryBtn.addEventListener("click", async () => {
  if (!contactForm.reportValidity()) return;

  const { subject, body } = buildInquiryText();
  const fullText = `${subject}\n\n${body}`;

  try {
    await navigator.clipboard.writeText(fullText);
    formFeedback.textContent = "Inquiry copied to your clipboard—paste it into WhatsApp or email anytime.";
  } catch {
    formFeedback.textContent = "Could not access clipboard automatically. Please use 'Send Inquiry via Email'.";
  }
});
