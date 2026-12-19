import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { checkImageFile, sanitizeUploadFolder } from '@/lib/uploadRules'

export async function POST(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const folder = formData.get('folder') as string | null

    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 })
    }

    // Check size and type before reading the bytes
    const check = checkImageFile(file)
    if (!check.ok) {
      return NextResponse.json({ error: check.reason }, { status: check.status })
    }

    const cleanFolder = sanitizeUploadFolder(folder)
    if (cleanFolder === null) {
      return NextResponse.json({ error: 'Invalid folder name' }, { status: 400 })
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    const base64Content = buffer.toString('base64')

    const token = process.env.GITHUB_TOKEN
    const owner = process.env.GITHUB_OWNER
    const repo = process.env.GITHUB_REPO
    const branch = process.env.GITHUB_BRANCH || 'main'

    if (!token || !owner || !repo) {
      return NextResponse.json({ error: 'GitHub storage credentials are not configured' }, { status: 500 })
    }

    const ext = check.ext
    // Generate a highly random unique key incorporating Date, random string, and a cryptographic-like string
    const randPart1 = Math.random().toString(36).substring(2, 10)
    const randPart2 = Math.random().toString(36).substring(2, 10)
    const uniqueFilename = `${Date.now()}-${randPart1}-${randPart2}.${ext}`

    // Normalize target folder path
    let targetPath = uniqueFilename
    if (cleanFolder) {
      targetPath = `${cleanFolder}/${uniqueFilename}`
    }

    const githubUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${targetPath}`
    let response: Response | null = null
    let data: any = null
    const maxRetries = 4

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      // Check if target file already exists to obtain its SHA (prevents 409 file collision)
      let sha: string | undefined = undefined
      try {
        const checkRes = await fetch(githubUrl, {
          method: 'GET',
          headers: {
            'Authorization': `token ${token}`,
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'markline-cms-uploader'
          }
        })
        if (checkRes.ok) {
          const checkData = await checkRes.json()
          if (checkData.sha) {
            sha = checkData.sha
          }
        }
      } catch {}

      const putBody: any = {
        message: `Upload product image: ${file.name}`,
        content: base64Content,
        branch: branch
      }
      if (sha) {
        putBody.sha = sha
      }

      response = await fetch(githubUrl, {
        method: 'PUT',
        headers: {
          'Authorization': `token ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'markline-cms-uploader'
        },
        body: JSON.stringify(putBody)
      })

      data = await response.json()
      console.log(`GitHub upload attempt ${attempt} status:`, response.status, data)

      if (response.ok) {
        break
      }

      // If 409 Conflict (git branch ref concurrency collision), wait and retry
      if (response.status === 409 && attempt < maxRetries) {
        console.warn(`GitHub upload 409 Conflict on attempt ${attempt}. Retrying in ${attempt * 800}ms...`)
        await new Promise((resolve) => setTimeout(resolve, attempt * 800))
        continue
      }

      break
    }

    if (!response || !response.ok) {
      console.error("GitHub upload failed error payload:", data)
      return NextResponse.json({ error: data?.message || 'GitHub upload failed' }, { status: response ? response.status : 500 })
    }

    const imageBase = (process.env.NEXT_PUBLIC_IMAGE_BASE_URL || 'https://images.shopmarkline.in').replace(/\/+$/, '')
    const cdnImageUrl = `${imageBase}/${targetPath.replace(/^\/+/, '')}`
    return NextResponse.json({ success: true, url: cdnImageUrl })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to upload file to GitHub' }, { status: 500 })
  }
}
