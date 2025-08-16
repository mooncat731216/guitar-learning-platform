'use client'

import { useState, useEffect, useCallback } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { Search, Filter, TrendingUp, Clock, Star, Play, User, Tag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import Link from 'next/link'

interface SearchResult {
  id: string
  title: string
  description: string
  type: 'course' | 'chapter'
  thumbnail_url: string | null
  instructor_name: string | null
  tags: string[]
  rank: number
  created_at: string
}

interface SearchFilters {
  type: string
  tags: string[]
  level: string
  sort: string
}

export default function SearchPage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  
  const [query, setQuery] = useState(searchParams.get('q') || '')
  const [results, setResults] = useState<SearchResult[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [total, setTotal] = useState(0)
  const [suggestions, setSuggestions] = useState<any[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [filters, setFilters] = useState<SearchFilters>({
    type: searchParams.get('type') || 'all',
    tags: searchParams.get('tags')?.split(',').filter(Boolean) || [],
    level: searchParams.get('level') || '',
    sort: searchParams.get('sort') || 'relevance'
  })

  const performSearch = useCallback(async (searchQuery: string, searchFilters: SearchFilters) => {
    if (!searchQuery.trim()) {
      setResults([])
      setTotal(0)
      return
    }

    setIsLoading(true)
    try {
      const params = new URLSearchParams({
        q: searchQuery,
        type: searchFilters.type,
        sort: searchFilters.sort,
        limit: '20'
      })

      if (searchFilters.tags.length > 0) {
        params.set('tags', searchFilters.tags.join(','))
      }
      if (searchFilters.level) {
        params.set('level', searchFilters.level)
      }

      const response = await fetch(`/api/search?${params}`)
      const data = await response.json()

      if (response.ok) {
        setResults(data.results || [])
        setTotal(data.total || 0)
      } else {
        console.error('Search failed:', data.error)
        setResults([])
        setTotal(0)
      }
    } catch (error) {
      console.error('Search error:', error)
      setResults([])
      setTotal(0)
    } finally {
      setIsLoading(false)
    }
  }, [])

  const getSuggestions = useCallback(async (searchQuery: string) => {
    if (searchQuery.length < 2) {
      setSuggestions([])
      return
    }

    try {
      const response = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery })
      })
      const data = await response.json()
      setSuggestions(data.suggestions || [])
    } catch (error) {
      console.error('Suggestions error:', error)
      setSuggestions([])
    }
  }, [])

  useEffect(() => {
    const initialQuery = searchParams.get('q') || ''
    if (initialQuery) {
      setQuery(initialQuery)
      performSearch(initialQuery, filters)
    }
  }, [searchParams, performSearch, filters])

  const handleSearch = (searchQuery: string) => {
    const params = new URLSearchParams()
    params.set('q', searchQuery)
    if (filters.type !== 'all') params.set('type', filters.type)
    if (filters.tags.length > 0) params.set('tags', filters.tags.join(','))
    if (filters.level) params.set('level', filters.level)
    if (filters.sort !== 'relevance') params.set('sort', filters.sort)

    router.push(`/search?${params}`)
  }

  const handleQueryChange = (value: string) => {
    setQuery(value)
    getSuggestions(value)
    setShowSuggestions(true)
  }

  const handleFilterChange = (newFilters: Partial<SearchFilters>) => {
    const updatedFilters = { ...filters, ...newFilters }
    setFilters(updatedFilters)
    if (query.trim()) {
      performSearch(query, updatedFilters)
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('zh-TW')
  }

  const getResultIcon = (type: string) => {
    return type === 'course' ? <Play className="h-4 w-4" /> : <Star className="h-4 w-4" />
  }

  const getResultLink = (result: SearchResult) => {
    return result.type === 'course' 
      ? `/courses/${result.id}` 
      : `/courses/${result.id}/learn` // 假設 chapter 需要 course_id
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="container mx-auto px-4 py-8">
        {/* Search Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-6">搜尋課程與內容</h1>
          
          {/* Search Input */}
          <div className="relative max-w-2xl">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
              <Input
                type="text"
                placeholder="搜尋課程、章節、技巧..."
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleSearch(query)
                    setShowSuggestions(false)
                  }
                }}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                className="pl-10 pr-4 py-3 bg-gray-900 border-gray-700 text-white text-lg"
              />
              <Button
                onClick={() => handleSearch(query)}
                className="absolute right-2 top-1/2 transform -translate-y-1/2 bg-green-500 hover:bg-green-600"
              >
                搜尋
              </Button>
            </div>

            {/* Search Suggestions */}
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 bg-gray-900 border border-gray-700 rounded-b-lg shadow-lg z-10">
                {suggestions.map((suggestion, index) => (
                  <button
                    key={index}
                    onClick={() => {
                      setQuery(suggestion.text)
                      handleSearch(suggestion.text)
                      setShowSuggestions(false)
                    }}
                    className="w-full px-4 py-2 text-left hover:bg-gray-800 flex items-center space-x-2"
                  >
                    {suggestion.type === 'popular' && <TrendingUp className="h-4 w-4 text-orange-400" />}
                    {suggestion.type === 'course' && <Play className="h-4 w-4 text-green-400" />}
                    {suggestion.type === 'tag' && <Tag className="h-4 w-4 text-blue-400" />}
                    <span>{suggestion.text}</span>
                    {suggestion.count && (
                      <span className="text-xs text-gray-500">({suggestion.count})</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="mb-6 flex flex-wrap items-center gap-4">
          {/* Content Type */}
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-400">類型:</span>
            <select
              value={filters.type}
              onChange={(e) => handleFilterChange({ type: e.target.value })}
              className="px-3 py-1 bg-gray-800 border border-gray-600 rounded text-white text-sm"
            >
              <option value="all">全部</option>
              <option value="course">課程</option>
              <option value="chapter">章節</option>
            </select>
          </div>

          {/* Level */}
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-400">難度:</span>
            <select
              value={filters.level}
              onChange={(e) => handleFilterChange({ level: e.target.value })}
              className="px-3 py-1 bg-gray-800 border border-gray-600 rounded text-white text-sm"
            >
              <option value="">全部</option>
              <option value="beginner">初級</option>
              <option value="intermediate">中級</option>
              <option value="advanced">高級</option>
            </select>
          </div>

          {/* Sort */}
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-400">排序:</span>
            <select
              value={filters.sort}
              onChange={(e) => handleFilterChange({ sort: e.target.value })}
              className="px-3 py-1 bg-gray-800 border border-gray-600 rounded text-white text-sm"
            >
              <option value="relevance">相關性</option>
              <option value="newest">最新</option>
              <option value="oldest">最舊</option>
            </select>
          </div>
        </div>

        {/* Results */}
        <div className="space-y-6">
          {/* Results Header */}
          {query && (
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">
                搜尋結果 "{query}" ({total} 個結果)
              </h2>
              {isLoading && (
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-green-500"></div>
              )}
            </div>
          )}

          {/* Results List */}
          {results.length > 0 ? (
            <div className="grid gap-4">
              {results.map((result) => (
                <Card key={result.id} className="bg-gray-900 border-gray-700 hover:border-gray-600 transition-colors">
                  <CardContent className="p-4">
                    <Link href={getResultLink(result)} className="block">
                      <div className="flex items-start space-x-4">
                        {/* Thumbnail */}
                        <div className="flex-shrink-0 w-24 h-16 bg-gray-800 rounded overflow-hidden">
                          {result.thumbnail_url ? (
                            <img
                              src={result.thumbnail_url}
                              alt={result.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              {getResultIcon(result.type)}
                            </div>
                          )}
                        </div>

                        {/* Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center space-x-2 mb-1">
                            <Badge variant="secondary" className="text-xs">
                              {result.type === 'course' ? '課程' : '章節'}
                            </Badge>
                            {result.instructor_name && (
                              <div className="flex items-center text-xs text-gray-400">
                                <User className="h-3 w-3 mr-1" />
                                {result.instructor_name}
                              </div>
                            )}
                            <div className="flex items-center text-xs text-gray-500">
                              <Clock className="h-3 w-3 mr-1" />
                              {formatDate(result.created_at)}
                            </div>
                          </div>

                          <h3 className="font-semibold text-white mb-2 line-clamp-1">
                            {result.title}
                          </h3>

                          {result.description && (
                            <p className="text-gray-400 text-sm line-clamp-2 mb-2">
                              {result.description}
                            </p>
                          )}

                          {/* Tags */}
                          {result.tags && result.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {result.tags.slice(0, 3).map((tag) => (
                                <Badge key={tag} variant="outline" className="text-xs border-gray-600 text-gray-400">
                                  {tag}
                                </Badge>
                              ))}
                              {result.tags.length > 3 && (
                                <span className="text-xs text-gray-500">+{result.tags.length - 3}</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </Link>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : query && !isLoading ? (
            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="p-8 text-center">
                <Search className="h-12 w-12 text-gray-500 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-white mb-2">找不到相關結果</h3>
                <p className="text-gray-400 mb-4">
                  試試調整搜尋關鍵詞或篩選條件
                </p>
                <div className="text-sm text-gray-500">
                  建議：使用更簡單的關鍵詞，或瀏覽熱門課程
                </div>
              </CardContent>
            </Card>
          ) : !query ? (
            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="p-8 text-center">
                <Search className="h-12 w-12 text-gray-500 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-white mb-2">開始搜尋</h3>
                <p className="text-gray-400">
                  輸入關鍵詞來搜尋課程、章節或技巧
                </p>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  )
}
