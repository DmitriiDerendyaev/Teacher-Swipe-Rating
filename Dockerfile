FROM nginx:1.27-alpine

# Replace default nginx config with SPA-friendly config
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Static build output (copied by GitHub Actions into github-actions/dist on VPS)
COPY dist/ /usr/share/nginx/html/

EXPOSE 80



