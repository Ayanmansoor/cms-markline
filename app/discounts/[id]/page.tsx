"use client"

import React from "react"
import { useParams } from "next/navigation"
import { DiscountForm } from "../components/discount-form"

export default function EditDiscountPage() {
  const params = useParams()
  const id = params?.id as string

  return <DiscountForm mode="edit" discountId={id} />
}
