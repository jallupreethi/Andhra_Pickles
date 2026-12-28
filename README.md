# Andhra Pickles Store — Docker & Kubernetes project

A starter full-stack ordering website inspired by the supplied Vag Foods screenshot.
It includes a responsive product catalogue, pack-size pricing, cart, checkout and PostgreSQL order persistence.

## Important before real business use

- All product prices are DEMO prices in INR. Confirm actual prices, ingredients, shelf life, delivery charges and applicable taxes before accepting customer orders.
- Product artwork currently uses emoji illustrations, not actual product photography.
- This starter does not include payment gateway, customer login, admin dashboard, WhatsApp/SMS notifications, shipping integration, GST invoices or production-grade abuse protection.
- Replace the demo brand assets/content with assets you own or are authorized to use.
- Do not expose PostgreSQL publicly. Set strong secrets and use HTTPS before production.

## Run locally with Docker Compose

Prerequisite: Docker Engine and Docker Compose plugin.

```bash
cp .env.example .env
# Edit .env and set a strong DB_PASSWORD
docker compose up -d --build
docker compose ps
docker compose logs -f app
```

Open http://localhost:3000

Health check:
```bash
curl http://localhost:3000/api/health
```

Stop:
```bash
docker compose down
```

Stop but preserve database data:
```bash
docker compose down
```

Delete database data permanently (only when intended):
```bash
docker compose down -v
```

## Useful Docker commands

```bash
docker images
docker ps
docker logs -f pickles-app
docker exec -it pickles-db psql -U picklesuser -d picklesdb
```

## Build and push image to Docker Hub

Replace `YOUR_DOCKERHUB_USERNAME`:

```bash
docker build -t YOUR_DOCKERHUB_USERNAME/andhra-pickles-store:v1 .
docker login
docker push YOUR_DOCKERHUB_USERNAME/andhra-pickles-store:v1
```

## Deploy to Kubernetes

Prerequisite: a working Kubernetes cluster and kubectl. The manifests use a 5Gi PVC; your cluster must have a default StorageClass or a suitable provisioner.

1. Edit `k8s/secret.example.yaml`; replace the placeholder password.
2. Apply the secret:
```bash
kubectl apply -f k8s/secret.example.yaml
```
3. Deploy PostgreSQL and wait:
```bash
kubectl apply -f k8s/postgres.yaml
kubectl rollout status deployment/pickles-postgres
```
4. Edit `k8s/app.yaml` and replace the image with your Docker Hub image.
5. Deploy app:
```bash
kubectl apply -f k8s/app.yaml
kubectl rollout status deployment/pickles-app
kubectl get pods,svc,pvc
```
6. Access via port-forward:
```bash
kubectl port-forward service/pickles-app 8080:80
```
Open http://localhost:8080

For Minikube from your laptop, run `minikube service pickles-app --url` in another terminal, or use the port-forward command above. If running kubectl on an EC2 host, port-forward binds to localhost by default; use an SSH tunnel or configure an Ingress/load balancer for safe external access.

## Database tables

- `products`: catalogue and pack prices
- `orders`: customer and order header
- `order_items`: ordered products, weight, quantity and price snapshot

## API

- `GET /api/health` — application/database health
- `GET /api/products` — active product catalogue
- `POST /api/orders` — validate and place an order; server recalculates totals from database prices

Example request:
```json
{
  "customerName": "Demo Customer",
  "phone": "9876543210",
  "address": "Visakhapatnam, Andhra Pradesh",
  "notes": "Call before delivery",
  "items": [{"productId": 1, "weight": "500g", "quantity": 2}]
}
```

## Suggested next production milestones

1. Admin login and protected product/price management.
2. Real product photos and inventory tracking.
3. Razorpay payment integration and order payment status.
4. Email/WhatsApp order notifications.
5. Domain, TLS, backups, monitoring, logging and CI/CD pipeline.
