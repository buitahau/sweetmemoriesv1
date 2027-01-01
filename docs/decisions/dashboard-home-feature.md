# Open questions: dashboard-home

Feature spec: [dashboard-home](../features/dashboard-home.md)

Found while writing the e2e suite ([task 04](../tasks/dashboard-home/04-e2e-dashboard-home.md)). Each user story should have a happy, a failure and an edge path; these are missing.

### Q-dh-failure: US-dashboard-home-1 has no failure scenario. What does the User see if the session lookup fails (auth server or database error)?

Options:
- Redirect to `/sign-in`, as for no session
- Show a generic error page with a retry link, never dashboard content
- Return a 5xx with no content

Recommended answer: Redirect to `/sign-in` (fail closed, nothing signed-in is rendered), then add it as US-dashboard-home-1 scenario 5.

Answer: Redirect to `/sign-in` (the recommended option). The code already does this: `getSession` catches the error and returns null. Added as US-dashboard-home-1 scenario 5. Recorded from the review findings; the product owner may overrule. Status: answered.

### Q-dh-anon: US-dashboard-home-2 has no happy or edge scenario. Which should be added?

Options:
- Edge: a signed-in User opening `/dashboard` with a trailing slash or query string still gets the dashboard, and an anonymous one is redirected without leaking the query
- Happy: after signing in from the redirect, the User returns to `/dashboard`
- Neither: the two scenarios are enough

Recommended answer: Add the edge scenario (trailing slash and query string for an anonymous visitor); skip the post-sign-in return until a redirect-back feature exists.

Answer: Add the edge scenario (trailing slash and query string for an anonymous visitor), as recommended. Added as US-dashboard-home-2 scenario 3. The post-sign-in return stays out until a redirect-back feature exists. Recorded from the review findings; the product owner may overrule. Status: answered.

### Q-dh-signout-fail: US-dashboard-home-3 has no stated failure scenario. The sign-out request failing is covered only by the task 03 extra test `T03_V1`. What should happen?

Options:
- Show an inline error (role status), keep the User on `/dashboard`, allow retry (what `T03_V1` asserts today)
- Clear the cookie client-side anyway and go to `/`

Recommended answer: Inline error and stay on the page, then add it as US-dashboard-home-3 scenario 4 so `T03_V1` maps to a spec scenario.

Answer: Inline error (role status), stay on `/dashboard`, allow retry (the recommended option, what task 03 built and `T03_V1` asserts). Added as US-dashboard-home-3 scenario 4. Recorded from the review findings; the product owner may overrule. Status: answered.
