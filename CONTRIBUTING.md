
# Contributing to Mergio

Thank you for your interest in contributing to Mergio! We welcome developers who want to learn, collaborate, and help build production-grade open-source software.

Mergio is a nationwide open-source initiative presented by Google Developer Groups (GDG) on Campus, KNIT Sultanpur.

## 1. Getting Started

Before contributing, please read the [README](README.md) to understand the project and its setup instructions.

### Prerequisites

Make sure you have the following installed:

- Git
- Node.js 24 or higher
- pnpm 12.6.0

### Setting Up the Project

Fork the repository and clone your fork:

```bash
git clone https://github.com/YOUR_USERNAME/Mergio-26.git
cd Mergio-26
```

Add the original repository as upstream:

```bash
git remote add upstream https://github.com/mergio-org/Mergio-26.git
```

Install dependencies and start the project:

```bash
pnpm install
pnpm db:generate
pnpm dev
```

For additional setup information, refer to the [README](README.md).

## 2. Branch Naming Convention

Create a separate branch for every issue or feature. Do not make changes directly on the main branch.

Use descriptive branch names with the following prefixes:

- `feat/` - New features
- `fix/` - Bug fixes
- `docs/` - Documentation changes
- `refactor/` - Code refactoring

Examples:

```bash
git switch -c feat/user-profile
git switch -c fix/login-validation
git switch -c docs/update-readme
```

Use a short and meaningful description in your branch name. Follow any additional instructions provided by maintainers.

## 3. Development Guidelines

- Keep changes focused on the assigned issue.
- Follow the existing project structure and coding conventions.
- Write clean, readable, and maintainable code.
- Avoid unrelated changes.
- Update relevant documentation whenever necessary.

### Database Schema Changes

If you modify the Prisma database schema:

- Create a database migration in development mode.
- Ensure the generated `migration.sql` file is included in your changes.
- Do not make schema changes without the corresponding migration.

### API Documentation

- Create or update documentation for every API endpoint you add or modify.
- Keep endpoint documentation accurate and up to date.

## 4. Code Quality Checks

Before submitting a pull request, run the following commands from the repository root:

```bash
pnpm lint
pnpm check-types
```

Fix any errors before opening your pull request.

If applicable, also run the relevant tests:

```bash
pnpm test
```

## 5. Commit Guidelines

Use clear and descriptive commit messages.

Examples:

```bash
git commit -m "feat: add user profile"
git commit -m "fix: resolve login validation"
git commit -m "docs: update contributing guide"
```

Do not add Claude or any other AI assistant as a commit co-author. Do not include AI-generated attribution in commit messages.

## 6. Submitting a Pull Request

1. Push your branch to your fork:

   ```bash
   git push origin your-branch-name
   ```

2. Open a pull request against the appropriate branch of the original repository.
3. Provide a clear description of your changes.
4. Link the related issue using `Closes #issue-number`.
5. Complete the pull request checklist.
6. Wait for maintainer review and address any requested changes.

Do not include AI-generated attribution in pull request descriptions.

## 7. Need Help?

- Read the project README.
- Check existing GitHub issues and pull requests.
- Ask questions in the relevant issue if you need clarification.

Thank you for contributing to Mergio!

**Learn together. Build together. Contribute to open source.**
