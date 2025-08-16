'use client'

import { useState } from 'react'
import { FileText, Image, Download, Eye, Music } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

interface Material {
  id: string
  title: string
  type: 'pdf' | 'image' | 'tab' | 'audio'
  url: string
}

interface MaterialsPanelProps {
  materials: Material[]
}

const materialIcons = {
  pdf: FileText,
  image: Image,
  tab: Music,
  audio: Music
}

const materialColors = {
  pdf: 'text-red-400',
  image: 'text-blue-400',
  tab: 'text-green-400',
  audio: 'text-purple-400'
}

const materialLabels = {
  pdf: 'PDF',
  image: '圖片',
  tab: '譜圖',
  audio: '音檔'
}

export function MaterialsPanel({ materials }: MaterialsPanelProps) {
  const [selectedMaterial, setSelectedMaterial] = useState<Material | null>(null)

  const handleDownload = (material: Material) => {
    // 實際應用中這裡會處理檔案下載
    const link = document.createElement('a')
    link.href = material.url
    link.download = material.title
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handlePreview = (material: Material) => {
    setSelectedMaterial(material)
  }

  if (materials.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-500">
        <FileText className="h-12 w-12 mb-4" />
        <p className="text-lg font-medium mb-2">暫無教材</p>
        <p className="text-sm">此章節尚未提供教材檔案</p>
      </div>
    )
  }

  return (
    <div className="h-full flex">
      {/* Materials List */}
      <div className="w-1/3 border-r border-gray-800 overflow-y-auto">
        <div className="p-4">
          <h3 className="font-semibold text-white mb-4">教材檔案</h3>
          <div className="space-y-2">
            {materials.map((material) => {
              const Icon = materialIcons[material.type]
              return (
                <div
                  key={material.id}
                  className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                    selectedMaterial?.id === material.id
                      ? 'bg-gray-700 border-green-500'
                      : 'bg-gray-800 border-gray-700 hover:bg-gray-700'
                  }`}
                  onClick={() => handlePreview(material)}
                >
                  <div className="flex items-start space-x-3">
                    <Icon className={`h-5 w-5 mt-0.5 ${materialColors[material.type]}`} />
                    <div className="flex-1 min-w-0">
                      <h4 className="font-medium text-white text-sm line-clamp-2">
                        {material.title}
                      </h4>
                      <div className="flex items-center justify-between mt-2">
                        <Badge 
                          variant="secondary" 
                          className="text-xs bg-gray-700 text-gray-300"
                        >
                          {materialLabels[material.type]}
                        </Badge>
                        <div className="flex space-x-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation()
                              handlePreview(material)
                            }}
                            className="h-6 w-6 p-0 text-gray-400 hover:text-white"
                          >
                            <Eye className="h-3 w-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDownload(material)
                            }}
                            className="h-6 w-6 p-0 text-gray-400 hover:text-white"
                          >
                            <Download className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Preview Area */}
      <div className="flex-1 flex flex-col">
        {selectedMaterial ? (
          <>
            {/* Preview Header */}
            <div className="p-4 border-b border-gray-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  {(() => {
                    const Icon = materialIcons[selectedMaterial.type]
                    return <Icon className={`h-5 w-5 ${materialColors[selectedMaterial.type]}`} />
                  })()}
                  <div>
                    <h3 className="font-semibold text-white">{selectedMaterial.title}</h3>
                    <p className="text-sm text-gray-400">
                      {materialLabels[selectedMaterial.type]}
                    </p>
                  </div>
                </div>
                <Button
                  onClick={() => handleDownload(selectedMaterial)}
                  className="bg-green-500 hover:bg-green-600 text-white"
                >
                  <Download className="h-4 w-4 mr-2" />
                  下載
                </Button>
              </div>
            </div>

            {/* Preview Content */}
            <div className="flex-1 p-4 overflow-auto">
              {selectedMaterial.type === 'pdf' && (
                <div className="w-full h-full bg-gray-800 rounded-lg flex items-center justify-center">
                  <div className="text-center text-gray-400">
                    <FileText className="h-16 w-16 mx-auto mb-4" />
                    <p className="text-lg font-medium mb-2">PDF 預覽</p>
                    <p className="text-sm mb-4">點擊下載按鈕查看完整內容</p>
                    <Button
                      onClick={() => handleDownload(selectedMaterial)}
                      variant="outline"
                      className="border-gray-600 text-gray-300 hover:bg-gray-700"
                    >
                      <Download className="h-4 w-4 mr-2" />
                      下載 PDF
                    </Button>
                  </div>
                </div>
              )}

              {selectedMaterial.type === 'image' && (
                <div className="w-full h-full bg-gray-800 rounded-lg flex items-center justify-center">
                  <img
                    src={selectedMaterial.url}
                    alt={selectedMaterial.title}
                    className="max-w-full max-h-full object-contain rounded"
                    onError={(e) => {
                      const target = e.target as HTMLImageElement
                      target.style.display = 'none'
                      const parent = target.parentElement
                      if (parent) {
                        parent.innerHTML = `
                          <div class="text-center text-gray-400">
                            <div class="h-16 w-16 mx-auto mb-4 flex items-center justify-center">
                              <svg class="h-16 w-16" fill="currentColor" viewBox="0 0 24 24">
                                <path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/>
                              </svg>
                            </div>
                            <p class="text-lg font-medium mb-2">圖片載入失敗</p>
                            <p class="text-sm">請嘗試下載檔案查看</p>
                          </div>
                        `
                      }
                    }}
                  />
                </div>
              )}

              {(selectedMaterial.type === 'tab' || selectedMaterial.type === 'audio') && (
                <div className="w-full h-full bg-gray-800 rounded-lg flex items-center justify-center">
                  <div className="text-center text-gray-400">
                    <Music className="h-16 w-16 mx-auto mb-4" />
                    <p className="text-lg font-medium mb-2">
                      {selectedMaterial.type === 'tab' ? '吉他譜' : '音檔'}
                    </p>
                    <p className="text-sm mb-4">點擊下載按鈕查看完整內容</p>
                    <Button
                      onClick={() => handleDownload(selectedMaterial)}
                      variant="outline"
                      className="border-gray-600 text-gray-300 hover:bg-gray-700"
                    >
                      <Download className="h-4 w-4 mr-2" />
                      下載檔案
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-500">
            <div className="text-center">
              <FileText className="h-12 w-12 mx-auto mb-4" />
              <p className="text-lg font-medium mb-2">選擇教材</p>
              <p className="text-sm">點擊左側教材檔案進行預覽</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
