#!/usr/bin/env bash
set -euo pipefail

marker='<!-- biota-pages-preview -->'
repo="repos/$GITHUB_REPOSITORY"
read -r -a entries <<< "$PREVIEWS"
for entry in "${entries[@]}"; do
  [[ "$entry" =~ ^([1-9][0-9]*):([0-9a-f]{40})$ ]] || continue
  number=${BASH_REMATCH[1]}
  revision=${BASH_REMATCH[2]}

  # The PR might have advanced or closed while Pages was deploying.
  current=$(gh api "$repo/pulls/$number" --jq '[.state, .head.repo.full_name, .head.sha] | @tsv')
  [[ "$current" == "open"$'\t'"$GITHUB_REPOSITORY"$'\t'"$revision" ]] || continue

  url="${PAGE_URL%/}/previews/pr-$number/"
  printf -v body '%s\n[Prévia do PR #%s](%s) · commit `%s`\n\nA prévia fica disponível enquanto este PR estiver aberto.' \
    "$marker" "$number" "$url" "${revision:0:7}"
  comments=$(gh api --paginate --slurp "$repo/issues/$number/comments?per_page=100")
  existing=$(jq -c --arg marker "$marker" '
    [.[][] | select(.user.login == "github-actions[bot]" and ((.body // "") | startswith($marker)))]
    | first // {}' <<< "$comments")
  id=$(jq -r '.id // empty' <<< "$existing")
  if [[ -z "$id" ]]; then
    gh api --method POST "$repo/issues/$number/comments" -f body="$body" > /dev/null
  elif [[ "$(jq -r '.body' <<< "$existing")" != "$body" ]]; then
    gh api --method PATCH "$repo/issues/comments/$id" -f body="$body" > /dev/null
  fi
done
