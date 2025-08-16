import { ImageResponse } from 'next/og'
import { NextRequest } from 'next/server'

export const runtime = 'edge'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    
    const title = searchParams.get('title') || 'MAGE Guitar'
    const subtitle = searchParams.get('subtitle') || '專業吉他線上學習平台'
    const tags = searchParams.get('tags')?.split(',') || []
    const level = searchParams.get('level') || ''
    const type = searchParams.get('type') || 'course'
    const instructor = searchParams.get('instructor') || ''

    // 根據類型設定顏色主題
    const getThemeColors = (type: string) => {
      switch (type) {
        case 'course':
          return {
            primary: '#10b981', // green-500
            secondary: '#065f46', // green-800
            accent: '#34d399', // green-400
          }
        case 'chapter':
          return {
            primary: '#3b82f6', // blue-500
            secondary: '#1e40af', // blue-800
            accent: '#60a5fa', // blue-400
          }
        case 'submission':
          return {
            primary: '#f59e0b', // amber-500
            secondary: '#92400e', // amber-800
            accent: '#fbbf24', // amber-400
          }
        default:
          return {
            primary: '#6366f1', // indigo-500
            secondary: '#4338ca', // indigo-700
            accent: '#818cf8', // indigo-400
          }
      }
    }

    const colors = getThemeColors(type)

    return new ImageResponse(
      (
        <div
          style={{
            height: '100%',
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#0f0f0f',
            backgroundImage: `linear-gradient(135deg, ${colors.secondary} 0%, #000000 100%)`,
            position: 'relative',
          }}
        >
          {/* Background Pattern */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundImage: `radial-gradient(circle at 25% 25%, ${colors.primary}20 0%, transparent 50%), radial-gradient(circle at 75% 75%, ${colors.accent}20 0%, transparent 50%)`,
            }}
          />
          
          {/* Logo/Brand */}
          <div
            style={{
              position: 'absolute',
              top: 40,
              left: 60,
              display: 'flex',
              alignItems: 'center',
              color: 'white',
              fontSize: 32,
              fontWeight: 'bold',
            }}
          >
            🎸 MAGE Guitar
          </div>

          {/* Type Badge */}
          {type && (
            <div
              style={{
                position: 'absolute',
                top: 40,
                right: 60,
                backgroundColor: colors.primary,
                color: 'white',
                padding: '8px 16px',
                borderRadius: '20px',
                fontSize: 18,
                fontWeight: '600',
                textTransform: 'uppercase',
              }}
            >
              {type === 'course' ? '課程' : type === 'chapter' ? '章節' : '作品'}
            </div>
          )}

          {/* Main Content */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              maxWidth: '900px',
              padding: '0 60px',
            }}
          >
            {/* Title */}
            <h1
              style={{
                fontSize: title.length > 30 ? 48 : 64,
                fontWeight: 'bold',
                color: 'white',
                lineHeight: 1.2,
                margin: '0 0 20px 0',
                textShadow: '0 4px 8px rgba(0,0,0,0.5)',
              }}
            >
              {title}
            </h1>

            {/* Subtitle */}
            {subtitle && (
              <p
                style={{
                  fontSize: 24,
                  color: '#d1d5db',
                  margin: '0 0 30px 0',
                  lineHeight: 1.4,
                }}
              >
                {subtitle}
              </p>
            )}

            {/* Tags and Level */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '12px',
                justifyContent: 'center',
                alignItems: 'center',
                marginBottom: '20px',
              }}
            >
              {level && (
                <div
                  style={{
                    backgroundColor: colors.accent,
                    color: '#000',
                    padding: '6px 12px',
                    borderRadius: '12px',
                    fontSize: 16,
                    fontWeight: '600',
                  }}
                >
                  {level}
                </div>
              )}
              
              {tags.slice(0, 3).map((tag, index) => (
                <div
                  key={index}
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.1)',
                    color: 'white',
                    padding: '6px 12px',
                    borderRadius: '12px',
                    fontSize: 16,
                    border: `1px solid ${colors.primary}`,
                  }}
                >
                  {tag.trim()}
                </div>
              ))}
            </div>

            {/* Instructor */}
            {instructor && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  color: colors.accent,
                  fontSize: 18,
                  fontWeight: '500',
                }}
              >
                👨‍🏫 {instructor}
              </div>
            )}
          </div>

          {/* Bottom Decoration */}
          <div
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              height: '8px',
              background: `linear-gradient(90deg, ${colors.primary} 0%, ${colors.accent} 50%, ${colors.primary} 100%)`,
            }}
          />
        </div>
      ),
      {
        width: 1200,
        height: 630,
      }
    )
  } catch (e: any) {
    console.log(`Failed to generate OG image: ${e.message}`)
    return new Response(`Failed to generate the image`, {
      status: 500,
    })
  }
}
