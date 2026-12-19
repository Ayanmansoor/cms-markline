import { NextResponse } from 'next/server'
import nodemailer from 'nodemailer'
import { getServiceSupabaseClient } from '@/lib/auth/service-client'

const getTransporter = () => {
  const cleanPass = (process.env.SMTP_PASS || '').replace(/['"]/g, '').replace(/\s+/g, '')
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: parseInt(process.env.SMTP_PORT || "587"),
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: cleanPass,
    },
  })
}

/** Finds the ADMIN user with this email. Starts from the role rows because listUsers() is paginated. */
async function findAdminByEmail(supabase: ReturnType<typeof getServiceSupabaseClient>, email: string) {
  const { data: roles, error } = await supabase
    .from('user_roles')
    .select('user_id')
    .eq('role', 'ADMIN')
  if (error) throw new Error(`Admin lookup failed: ${error.message}`)

  const adminIds = Array.from(new Set((roles || []).map((r: any) => r.user_id).filter(Boolean)))
  const results = await Promise.all(adminIds.map((id) => supabase.auth.admin.getUserById(id)))
  const admin = results.map((r) => r.data.user).find((u) => u?.email?.toLowerCase() === email)

  const failed = results.find((r) => r.error && r.error.status !== 404)
  if (!admin && failed) throw new Error(`Admin lookup failed: ${failed.error?.message}`)
  return admin
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null)
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 })
    }

    const supabaseAdmin = getServiceSupabaseClient()
    const user = await findAdminByEmail(supabaseAdmin, email)
    if (!user?.email) {
      return NextResponse.json({ error: "Access denied. Admin privileges required." }, { status: 403 })
    }

    // Supabase creates the code, expires it and accepts it once. It must only ever leave
    // this server by email: never return it, log it or put it in a cookie.
    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email: user.email,
    })
    const otp = linkData?.properties?.email_otp
    if (linkError || !otp) {
      throw new Error(`Could not create login code: ${linkError?.message || 'no code returned'}`)
    }

    // Send email via nodemailer
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <h2 style="color: #0f172a; border-bottom: 2px solid #3b82f6; padding-bottom: 10px; margin-top: 0;">CMS Admin Login</h2>
        <p style="color: #334155; font-size: 16px; line-height: 1.5;">Your one-time password (OTP) to login is:</p>
        <div style="background-color: #f8fafc; padding: 15px; border-radius: 8px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 5px; color: #0f172a;">
          ${otp}
        </div>
        <p style="color: #64748b; font-size: 12px; margin-top: 20px;">This code will expire shortly. Do not share it with anyone.</p>
      </div>
    `

    await getTransporter().sendMail({
      from: `"Markline CMS" <${process.env.SMTP_USER}>`,
      to: user.email,
      subject: "Your Admin Login OTP",
      html: htmlContent
    })

    // The code itself is never returned, only how many digits it has (for the login form boxes).
    return NextResponse.json({ success: true, message: "OTP sent", codeLength: otp.length })
  } catch (error: any) {
    console.error("Error sending OTP email:", error?.code || "", error?.message || error)
    if (error.code === 'EAUTH' || error.responseCode === 535 || (error.message && error.message.includes('535'))) {
      return NextResponse.json({ 
        error: "Gmail SMTP Auth Error: The App Password (SMTP_PASS in .env) was rejected by Google (535 Bad Credentials). Please update SMTP_PASS in .env with a new Gmail 16-character App Password." 
      }, { status: 500 })
    }
    return NextResponse.json({ error: "Failed to send OTP email. Please try again." }, { status: 500 })
  }
}
