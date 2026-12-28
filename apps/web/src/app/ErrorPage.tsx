import { useLocation, useRouteError } from 'react-router'

import { errorMessage } from '@desk/api-client'
import { Button, ButtonLink, EmptyState, Row } from '@desk/ui-kit'

/** In place of a page that broke while it was drawn or loaded. The left rail stays, so other pages still open. */
export function ErrorPage() {
  const error = useRouteError()
  const { pathname } = useLocation()
  return (
    <EmptyState title="This page stopped working">
      <p>
        The trading engine runs on the server, so this does not touch your trades. Load the page again. If it
        happens again, send the text below to whoever looks after the desk.
      </p>
      <Row>
        <Button
          kind="primary"
          onClick={() => {
            window.location.reload()
          }}
        >
          Load the page again
        </Button>
        <ButtonLink href="/">Go to Live</ButtonLink>
      </Row>
      <details>
        <summary>What went wrong</summary>
        <code>
          {pathname}: {errorMessage(error)}
        </code>
      </details>
    </EmptyState>
  )
}
