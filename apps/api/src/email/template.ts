import { createElement, type CSSProperties } from "react"

import { render } from "@react-email/render"

export type TransactionalEmailContent = {
  title: string

  body: string

  actionUrl: string

  actionLabel?: string

  footerText?: string
}

export type RenderedTransactionalEmail = {
  html: string
  text: string
}

function TransactionalEmail({
  title,

  body,

  actionUrl,

  actionLabel,

  footerText,
}: TransactionalEmailContent) {
  const resolvedActionLabel = actionLabel ?? "Open OddJobs"
  const resolvedFooterText =
    footerText ??
    "This is a service update about your OddJobs account. It is not a marketing email."
  const pageStyle: CSSProperties = {
    margin: 0,

    backgroundColor: "#f4f6f8",

    color: "#17212b",

    fontFamily: "Arial, sans-serif",
  }

  const cardStyle: CSSProperties = {
    maxWidth: "560px",

    backgroundColor: "#ffffff",

    borderRadius: "12px",
  }

  return createElement(
    "html",

    { lang: "en" },

    createElement(
      "head",

      null,

      createElement("meta", { charSet: "utf-8" }),

      createElement("meta", {
        name: "viewport",

        content: "width=device-width, initial-scale=1",
      }),

      createElement("title", null, title),
    ),

    createElement(
      "body",

      { style: pageStyle },

      createElement(
        "table",

        {
          role: "presentation",

          width: "100%",

          cellPadding: "0",

          cellSpacing: "0",

          style: { backgroundColor: "#f4f6f8", padding: "32px 12px" },
        },

        createElement(
          "tbody",

          null,

          createElement(
            "tr",

            null,

            createElement(
              "td",

              { align: "center" },

              createElement(
                "table",

                {
                  role: "presentation",

                  width: "100%",

                  cellPadding: "0",

                  cellSpacing: "0",

                  style: cardStyle,
                },

                createElement(
                  "tbody",

                  null,

                  createElement(
                    "tr",

                    null,

                    createElement(
                      "td",

                      { style: { padding: "28px 32px 8px" } },

                      createElement(
                        "p",

                        {
                          style: {
                            margin: 0,

                            color: "#176b5b",

                            fontSize: "13px",

                            fontWeight: 700,

                            letterSpacing: "0.08em",

                            textTransform: "uppercase",
                          },
                        },

                        "OddJobs",
                      ),

                      createElement(
                        "h1",

                        {
                          style: {
                            margin: "20px 0 12px",

                            fontSize: "24px",

                            lineHeight: 1.3,
                          },
                        },

                        title,
                      ),

                      createElement(
                        "p",

                        {
                          style: {
                            margin: "0 0 24px",

                            color: "#43515e",

                            fontSize: "16px",

                            lineHeight: 1.6,
                          },
                        },

                        body,
                      ),

                      createElement(
                        "a",

                        {
                          href: actionUrl,

                          style: {
                            display: "inline-block",

                            padding: "12px 18px",

                            borderRadius: "8px",

                            backgroundColor: "#176b5b",

                            color: "#ffffff",

                            fontSize: "15px",

                            fontWeight: 700,

                            textDecoration: "none",
                          },
                        },

                        resolvedActionLabel,
                      ),
                    ),
                  ),

                  createElement(
                    "tr",

                    null,

                    createElement(
                      "td",

                      { style: { padding: "24px 32px 28px" } },

                      createElement("hr", {
                        style: {
                          border: 0,

                          borderTop: "1px solid #e7ebee",

                          margin: "0 0 16px",
                        },
                      }),

                      createElement(
                        "p",

                        {
                          style: {
                            margin: 0,

                            color: "#687783",

                            fontSize: "12px",

                            lineHeight: 1.5,
                          },
                        },

                        resolvedFooterText,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  )
}

export async function renderTransactionalEmail(
  content: TransactionalEmailContent,
): Promise<RenderedTransactionalEmail> {
  const html = await render(createElement(TransactionalEmail, content))

  const text = `${content.title}\n\n${content.body}\n\n${content.actionLabel ?? "Open OddJobs"}: ${content.actionUrl}`

  return { html, text }
}

export default TransactionalEmail
