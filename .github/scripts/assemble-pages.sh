#!/usr/bin/env bash
set -euo pipefail

site_dir=$1
preview_list=$2

export_site() {
  local revision=$1 destination=$2 path
  local -a paths=()

  # Export only browser assets. PR code runs in the browser, never in Actions.
  for path in index.html style.css src data; do
    if git cat-file -e "$revision:$path"; then
      paths+=("$path")
    fi
  done
  [[ ${#paths[@]} -gt 0 ]] || return 1
  mkdir -p "$destination" || return 1
  git archive "$revision" -- "${paths[@]}" | tar -xf - -C "$destination" || return 1
  if [[ -n "$(find "$destination" -type l -print -quit)" || ! -f "$destination/index.html" ]]; then
    return 1
  fi
}

export_site HEAD "$site_dir"
mkdir -p "$site_dir/previews"
preview_index="$site_dir/previews/index.html"
cat > "$preview_index" <<'HTML'
<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pré-visualizações · Biota</title>
<h1>Pré-visualizações do Biota</h1>
<p><a href="../">Abrir a versão principal</a></p>
<ul>
HTML

while IFS=$'\t' read -r number revision; do
  git fetch --no-tags --depth=1 origin "$revision"
  preview_dir="$site_dir/previews/pr-$number"
  if export_site "$revision" "$preview_dir"; then
    printf '<li><a href="pr-%s/">PR #%s</a></li>\n' "$number" "$number" >> "$preview_index"
  else
    rm -rf -- "$preview_dir"
    printf '::warning::Pré-visualização indisponível para o PR #%s\n' "$number"
  fi
done < "$preview_list"

cat >> "$preview_index" <<'HTML'
</ul>
<p>As pré-visualizações aparecem aqui enquanto os PRs estão abertos.</p>
</html>
HTML
