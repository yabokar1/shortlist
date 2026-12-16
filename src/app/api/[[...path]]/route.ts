import { handleApi } from "../../../http"

export const dynamic = "force-dynamic"

export function GET(request: Request) {
  return handleApi(request)
}

export function POST(request: Request) {
  return handleApi(request)
}

export function PUT(request: Request) {
  return handleApi(request)
}
