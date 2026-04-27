import React, { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Terminal, Code2 } from 'lucide-react'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { tutorialChapters } from './tutorialData'

export default function Tutorial() {
  const [activeChapter, setActiveChapter] = useState(tutorialChapters[0].id)
  const contentRef = useRef(null)

  useEffect(() => {
    const handleScroll = () => {
      if (!contentRef.current) return
      
      const sections = contentRef.current.querySelectorAll('.chapter')
      let currentActive = activeChapter
      
      sections.forEach(section => {
        const rect = section.getBoundingClientRect()
        // If the top of the section is somewhat near the top of the viewport
        if (rect.top >= 0 && rect.top < window.innerHeight * 0.5) {
          currentActive = section.id
        }
      })
      
      setActiveChapter(currentActive)
    }

    const currentRef = contentRef.current
    if (currentRef) {
      currentRef.addEventListener('scroll', handleScroll)
    }
    
    return () => {
      if (currentRef) {
        currentRef.removeEventListener('scroll', handleScroll)
      }
    }
  }, [activeChapter])

  const activeData = tutorialChapters.find(c => c.id === activeChapter) || tutorialChapters[0]

  return (
    <div className="tutorial-layout">
      <div className="tutorial-nav">
        <Link to="/" className="btn btn-secondary btn-sm" style={{ padding: '0.4rem 0.8rem', borderRadius: '8px' }}>
          <ArrowLeft size={16} /> Back to App
        </Link>
      </div>

      <div className="tutorial-content" ref={contentRef}>
        <div style={{ maxWidth: 600, margin: '0 auto' }}>
          <div style={{ marginBottom: '4rem', marginTop: '1rem' }}>
            <span className="badge blue" style={{ marginBottom: '1rem', padding: '4px 12px', fontSize: '0.85rem' }}>Interactive Guide</span>
            <h1 style={{ fontSize: '2.5rem', color: '#f8fafc', marginBottom: '1rem', letterSpacing: '-0.5px' }}>Learn Go Backend</h1>
            <p style={{ color: '#94a3b8', fontSize: '1.15rem', lineHeight: 1.6 }}>
              Follow this step-by-step guide to understand exactly how the Codeforces 1v1 backend was built. Scroll down to advance.
            </p>
          </div>

          {tutorialChapters.map((chapter) => (
            <div key={chapter.id} id={chapter.id} className="chapter">
              <h2>{chapter.title}</h2>
              <div className="chapter-body">
                {chapter.content.split('\n\n').map((paragraph, i) => {
                  // Render markdown-like bold (basic replacement)
                  const formatted = paragraph.split('**').map((text, j) => 
                    j % 2 === 1 ? <strong key={j} style={{ color: '#e2e8f0' }}>{text}</strong> : text
                  )
                  // Render markdown-like code tags
                  const withCodeTags = formatted.map((part, k) => {
                    if (typeof part === 'string') {
                      return part.split('`').map((text, m) => 
                        m % 2 === 1 ? <code key={m} style={{ background: '#1e2535', padding: '2px 6px', borderRadius: '4px', color: '#60a5fa', fontSize: '0.9em' }}>{text}</code> : text
                      )
                    }
                    return part
                  })

                  return <p key={i}>{withCodeTags}</p>
                })}
              </div>
            </div>
          ))}
          
          <div style={{ height: '30vh' }}></div>
        </div>
      </div>

      <div className="tutorial-playground">
        <div className="code-container fade-in">
          <div className="code-header">
            <div className="row" style={{ gap: '6px', marginRight: '1rem' }}>
              <div className="mac-dot red"></div>
              <div className="mac-dot yellow"></div>
              <div className="mac-dot green"></div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#64748b', fontSize: '0.85rem' }}>
              {activeData.isTerminal ? <Terminal size={14} /> : <Code2 size={14} />}
              {activeData.isTerminal ? 'bash' : `${activeData.id}.go`}
            </div>
          </div>
          <div className="code-body" style={{ margin: 0, padding: 0 }}>
            <SyntaxHighlighter
              language={activeData.language}
              style={vscDarkPlus}
              customStyle={{
                margin: 0,
                padding: '1.5rem',
                background: 'transparent',
                fontSize: '0.95rem',
                lineHeight: '1.5',
              }}
            >
              {activeData.code}
            </SyntaxHighlighter>
          </div>
        </div>
      </div>
    </div>
  )
}
