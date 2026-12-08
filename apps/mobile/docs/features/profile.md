# Role tabs, More and Profile

Roadmap task: 1.3. Layout of More and Profile changed on the owner's request (decision M38).

## Who and why

Every signed-in person needs to get to their work in one tap, and to keep their own name, email and password right.

## Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| Tabs | `/home`, `/market`, … | The role's five tabs, from `product-scope.md` | |
| More | `/more` | Everything else for the role, in groups, with an icon on each row | |
| Profile | `/profile` | Initials, account type, name, email; Edit profile and Change password | Sign out |
| Edit profile | `/profile/edit` | First name, last name, email | Save changes |
| Change password | `/profile/password` | Current, new and confirmation | Change password |
| Not built yet | the tab's or row's path | "<name> isn't in the app yet. Use the web portal for now." | |
| Admin | `/` | "Admin work is done on the web portal." and Sign out | |

- Home has your initials at the top right; they open Profile.
- Users have no phone number, so none is shown.
- The current password field appears only after the email is changed.
- Saving the profile goes back to it.
- Sign out asks first: "You'll need your email and password to sign in again."
- A path is the same for every role. It is a tab for some and opens over the tabs for others: `/stocks` is a tab for
  sellers and a More row for suppliers.

## API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| Save profile (only changed fields) | `PATCH /auth/me` | The returned user replaces the saved one |
| Change password | `POST /auth/me/password` | Nothing; this phone stays signed in |

Missing from the API: nothing.

## What can go wrong

| Situation | What the user sees |
|---|---|
| Wrong current password, or passwords differ (400) | The server's message at the top of the form |
| Email already used (409) | The server's message at the top of the form |
| No connection | "Can't reach the server…"; what was typed stays |

## Acceptance criteria

- [x] Given Home, when your initials are tapped, then your profile opens.
- [x] Given More, then its rows are grouped, and Sign out is on the profile instead.
- [x] Given a supplier, seller or buyer, when signed in, then their tabs from `product-scope.md` are shown.
- [x] Given an admin, when signed in, then only the web portal message and Sign out are shown.
- [x] Given a changed name, when saved, then it is shown everywhere without signing in again.
- [x] Given a password change, when it succeeds, then this phone stays signed in.

## Not included

- The screens behind the other tabs and rows (tasks 2.1 onwards).
- Account deletion (6.1).
