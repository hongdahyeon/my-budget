import { useCallback, useEffect, useMemo, useState } from 'react';
import { CKEditor } from '@ckeditor/ckeditor5-react';
import {
  Alignment,
  Bold,
  ClassicEditor,
  Essentials,
  Font,
  Heading,
  Italic,
  Paragraph,
  Strikethrough,
  Underline,
} from 'ckeditor5';
import 'ckeditor5/ckeditor5.css';

type ViewMode = 'month' | 'week';
type EventCategory = 'budget' | 'schedule' | 'diary';
type FilterMode = 'all' | 'budget' | 'schedule';

interface CategoryTag {
  id: number;
  type: EventCategory;
  name: string;
  usage_count?: number;
}

interface CalendarEvent {
  id: number;
  category: EventCategory;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  title: string;
  amount: number;
  memo: string;
  content?: string;
  checked?: number;
  mood?: string;
  categories: CategoryTag[];
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const DIARY_MOODS = [
  { label: '행복', icon: '😊' },
  { label: '보통', icon: '😐' },
  { label: '피곤', icon: '😴' },
  { label: '슬픔', icon: '😢' },
  { label: '화남', icon: '😠' },
] as const;

function getMoodIcon(mood: string): string {
  return DIARY_MOODS.find((item) => item.label === mood)?.icon ?? '😐';
}

const CATEGORY_LABEL: Record<EventCategory, string> = {
  budget: '가게부',
  schedule: '일정표',
  diary: '다이어리',
};

// Date 객체를 'YYYY-MM-DD' 형식의 문자열 키로 변환
function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// 숫자 문자열에 천단위 콤마 적용
function formatAmountWithCommas(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('ko-KR');
}

// 월별 달력(6주 x 7일 = 42칸)에 표시할 날짜 배열 생성
function getMonthGridDays(baseDate: Date): Date[] {
  const year = baseDate.getFullYear();
  const month = baseDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const startOffset = firstDay.getDay();
  const startDate = new Date(year, month, 1 - startOffset);

  return Array.from({ length: 42 }, (_, idx) => {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + idx);
    return d;
  });
}

// 주별 달력(일~토 = 7칸)에 표시할 날짜 배열 생성
function getWeekGridDays(baseDate: Date): Date[] {
  const startOffset = baseDate.getDay();
  const startDate = new Date(baseDate);
  startDate.setDate(baseDate.getDate() - startOffset);

  return Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + idx);
    return d;
  });
}

// 두 날짜 키 사이의 모든 날짜 키(YYYY-MM-DD) 배열 반환
function getDateRangeKeys(startKey: string, endKey: string): string[] {
  const [fromKey, toKey] = startKey <= endKey ? [startKey, endKey] : [endKey, startKey];
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);

  const cursor = new Date(fy, fm - 1, fd);
  const end = new Date(ty, tm - 1, td);
  const result: string[] = [];

  while (cursor <= end) {
    result.push(formatDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return result;
}

/** 월별/주별 보기, 가게부/일정표 필터, 드래그 범위 선택, 다중 카테고리(Select2 스타일) 및 CRUD API 연동을 제공하는 달력 화면 */
export function CalendarPage() {
  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [allCategories, setAllCategories] = useState<CategoryTag[]>([]);
  const [loading, setLoading] = useState(false);

  // 날짜 드래그 선택 상태
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartKey, setDragStartKey] = useState<string | null>(null);
  const [selectedDates, setSelectedDates] = useState<string[]>(() => [
    formatDateKey(new Date()),
  ]);

  // 등록/수정 모달 상태
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [category, setCategory] = useState<EventCategory>('budget');
  const [modalStartDate, setModalStartDate] = useState('');
  const [modalEndDate, setModalEndDate] = useState('');
  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [memo, setMemo] = useState('');
  const [diaryMemo, setDiaryMemo] = useState('');
  const [mood, setMood] = useState('행복');
  const [diaryViewMode, setDiaryViewMode] = useState(false);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);
  const [categorySearch, setCategorySearch] = useState('');
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const todayKey = useMemo(() => formatDateKey(new Date()), []);

  // 전역 mouseup으로 드래그 종료 처리
  useEffect(() => {
    if (!isDragging) return;
    const handleMouseUp = () => {
      setIsDragging(false);
      setDragStartKey(null);
    };
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, [isDragging]);

  const days = useMemo(
    () =>
      viewMode === 'month'
        ? getMonthGridDays(currentDate)
        : getWeekGridDays(currentDate),
    [viewMode, currentDate]
  );

  // 현재 달력 그리드의 시작일~종료일에 맞춰 서버에서 항목 조회
  const fetchItems = useCallback(async () => {
    if (days.length === 0) return;
    const start = formatDateKey(days[0]);
    const end = formatDateKey(days[days.length - 1]);
    setLoading(true);
    try {
      const res = await fetch(
        `/api/calendar/items?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
        { credentials: 'include' }
      );
      if (!res.ok) return;
      const data = (await res.json()) as { items?: CalendarEvent[] };
      setEvents(data.items ?? []);
    } finally {
      setLoading(false);
    }
  }, [days]);

  // 카테고리 목록 조회
  const fetchCategories = useCallback(async () => {
    const res = await fetch('/api/calendar/categories', {
      credentials: 'include',
    });
    if (!res.ok) return;
    const data = (await res.json()) as { categories?: CategoryTag[] };
    setAllCategories(data.categories ?? []);
  }, []);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  useEffect(() => {
    void fetchCategories();
  }, [fetchCategories]);

  // 현재 필터(전체/가게부/일정표)에 맞는 이벤트 목록
  const filteredEvents = useMemo(() => {
    const regularEvents = events.filter((ev) => ev.category !== 'diary');
    if (filterMode === 'all') return regularEvents;
    return regularEvents.filter((ev) => ev.category === filterMode);
  }, [events, filterMode]);

  // 현재 모달 구분(가게부/일정표)에 해당하는 카테고리 목록
  // 현재 모달에서 선택한 구분(가계부/일정표)에 맞는 카테고리만 필터링
  const availableCategories = useMemo(
    () => allCategories.filter((c) => c.type === category),
    [allCategories, category]
  );

  // 검색어로 필터링된 카테고리 목록
  const filteredCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return availableCategories;
    return availableCategories.filter((c) => c.name.toLowerCase().includes(q));
  }, [availableCategories, categorySearch]);

  const selectedDateSet = useMemo(() => new Set(selectedDates), [selectedDates]);

  const headerLabel = useMemo(() => {
    const y = currentDate.getFullYear();
    const m = currentDate.getMonth() + 1;
    if (viewMode === 'month') {
      return `${y}년 ${m}월`;
    }
    const first = days[0];
    const last = days[days.length - 1];
    return `${first.getFullYear()}년 ${first.getMonth() + 1}월 ${first.getDate()}일 ~ ${last.getMonth() + 1}월 ${last.getDate()}일`;
  }, [currentDate, viewMode, days]);

  // 현재 보기 모드(월별/주별)에 따른 이전·다음 단위 이동
  const handleMove = (direction: -1 | 1) => {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      if (viewMode === 'month') {
        next.setMonth(prev.getMonth() + direction);
      } else {
        next.setDate(prev.getDate() + direction * 7);
      }
      return next;
    });
  };

  const handleToday = () => {
    const now = new Date();
    setCurrentDate(now);
    setSelectedDates([formatDateKey(now)]);
  };

  // 날짜 셀 드래그 시작
  const handleDateMouseDown = (dateKey: string) => {
    setIsDragging(true);
    setDragStartKey(dateKey);
    setSelectedDates([dateKey]);
  };

  // 드래그 중 다른 날짜 셀 진입 시 범위 업데이트
  const handleDateMouseEnter = (dateKey: string) => {
    if (!isDragging || !dragStartKey) return;
    setSelectedDates(getDateRangeKeys(dragStartKey, dateKey));
  };

  // 신규 등록 모달 열기
  const openCreateModal = () => {
    if (selectedDates.length === 0) return;
    setEditingId(null);
    setCategory(filterMode === 'all' ? 'budget' : filterMode);
    setModalStartDate(selectedDates[0]);
    setModalEndDate(selectedDates[selectedDates.length - 1]);
    setTitle('');
    setAmountInput('');
    setMemo('');
    setDiaryMemo('');
    setMood('행복');
    setDiaryViewMode(false);
    setSelectedCategoryIds([]);
    setNewCategoryName('');
    setFormError('');
    setModalOpen(true);
  };

  // 기존 항목 수정 모달 열기
  const openEditModal = (ev: CalendarEvent) => {
    setEditingId(ev.id);
    setCategory(ev.category);
    setModalStartDate(ev.start_date);
    setModalEndDate(ev.end_date);
    setTitle(ev.title);
    setAmountInput(ev.amount > 0 ? ev.amount.toLocaleString('ko-KR') : '');
    if (ev.category === 'diary') {
      setMemo(ev.content || '');
      setDiaryMemo(ev.memo || '');
      setMood(ev.mood || '행복');
      setDiaryViewMode(false);
    } else {
      setMemo(ev.memo);
      setDiaryMemo('');
      setMood('행복');
      setDiaryViewMode(false);
    }
    setSelectedCategoryIds(ev.categories.map((c) => c.id));
    setNewCategoryName('');
    setFormError('');
    setModalOpen(true);
  };

  // 다이어리 전용: 신규 입력 또는 기존 항목의 조회 모달 열기
  const openDiaryModal = () => {
    if (selectedDates.length !== 1) return;
    const targetDate = selectedDates[0];
    const existing = events.find(
      (ev) => ev.category === 'diary' && ev.start_date === targetDate
    );

    setCategory('diary');
    setModalStartDate(targetDate);
    setModalEndDate(targetDate);
    setSelectedCategoryIds([]);
    setFormError('');

    if (existing) {
      setEditingId(existing.id);
      setTitle(existing.title);
      setAmountInput('');
      setMemo(existing.content || '');
      setDiaryMemo(existing.memo || '');
      setMood(existing.mood || '행복');
      setDiaryViewMode(true);
    } else {
      setEditingId(null);
      setTitle('');
      setAmountInput('');
      setMemo('');
      setDiaryMemo('');
      setMood('행복');
      setDiaryViewMode(false);
    }
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingId(null);
    setDiaryViewMode(false);
    setFormError('');
  };

  // 구분(가게부/일정표) 변경 시 선택된 카테고리 초기화
  const handleCategoryTypeChange = (nextType: EventCategory) => {
    setCategory(nextType);
    setSelectedCategoryIds([]);
    setNewCategoryName('');
    setFormError('');
  };

  // 다중 카테고리 토글
  const toggleCategoryId = (id: number) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // 새 카테고리 추가 후 자동 선택
  const handleAddCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    setFormError('');

    const res = await fetch('/api/calendar/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ type: category, name: trimmed }),
    });
    const data = (await res.json()) as {
      category?: CategoryTag;
      error?: string;
    };
    if (!res.ok || !data.category) {
      setFormError(data.error || '카테고리 추가에 실패했습니다.');
      return;
    }

    const created = data.category;
    setAllCategories((prev) =>
      prev.some((c) => c.id === created.id) ? prev : [...prev, created]
    );
    setSelectedCategoryIds((prev) =>
      prev.includes(created.id) ? prev : [...prev, created.id]
    );
    setNewCategoryName('');
    setCategorySearch('');
  };

  // 미사용 카테고리 삭제
  const handleDeleteCategory = async (cat: CategoryTag) => {
    if ((cat.usage_count ?? 0) > 0) return;
    setFormError('');

    const res = await fetch(`/api/calendar/categories/${cat.id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const data = (await res.json()) as { deleted?: boolean; error?: string };
    if (!res.ok || !data.deleted) {
      setFormError(data.error || '카테고리 삭제에 실패했습니다.');
      return;
    }

    setAllCategories((prev) => prev.filter((c) => c.id !== cat.id));
    setSelectedCategoryIds((prev) => prev.filter((id) => id !== cat.id));
  };

  // 모달 폼 제출 시 신규 등록 또는 수정 API 호출
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedTitle = title.trim();
    if (!trimmedTitle || !modalStartDate || !modalEndDate) {
      setFormError('시작일, 종료일, 내용을 모두 입력하세요.');
      return;
    }

    const numericAmount = Number(amountInput.replace(/\D/g, '') || '0');
    if (category === 'budget' && numericAmount <= 0) {
      setFormError('가게부 항목은 0보다 큰 금액을 입력해야 합니다.');
      return;
    }

    const [start_date, end_date] =
      modalStartDate <= modalEndDate
        ? [modalStartDate, modalEndDate]
        : [modalEndDate, modalStartDate];

    setSaving(true);
    try {
      const url = editingId
        ? `/api/calendar/items/${editingId}`
        : '/api/calendar/items';
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          category,
          start_date,
          end_date,
          title: trimmedTitle,
          amount: category === 'budget' ? numericAmount : 0,
          memo: category === 'diary' ? diaryMemo.trim() : memo.trim(),
          content: category === 'diary' ? memo : '',
          mood: category === 'diary' ? mood : '',
          categoryIds: selectedCategoryIds,
        }),
      });

      const data = (await res.json()) as {
        item?: CalendarEvent;
        error?: string;
      };
      if (!res.ok || !data.item) {
        setFormError(data.error || '저장에 실패했습니다.');
        return;
      }

      await fetchItems();
      closeModal();
    } catch {
      setFormError('서버와 통신할 수 없습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async (id: number) => {
    const res = await fetch(`/api/calendar/items/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (res.ok) {
      setEvents((prev) => prev.filter((ev) => ev.id !== id));
    }
  };

  // 선택된 날짜 범위와 겹치는 이벤트를 중복 없이 1건씩 반환
  const selectedEvents = useMemo(() => {
    if (selectedDates.length === 0) return [];
    const minSelected = selectedDates[0];
    const maxSelected = selectedDates[selectedDates.length - 1];
    return filteredEvents.filter(
      (ev) => ev.start_date <= maxSelected && ev.end_date >= minSelected
    );
  }, [selectedDates, filteredEvents]);

  const selectionLabel = useMemo(() => {
    if (selectedDates.length === 0) return '날짜를 선택하세요';
    if (selectedDates.length === 1) return selectedDates[0];
    return `${selectedDates[0]} ~ ${selectedDates[selectedDates.length - 1]} (${selectedDates.length}일)`;
  }, [selectedDates]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleMove(-1)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            이전
          </button>
          <button
            type="button"
            onClick={handleToday}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            오늘
          </button>
          <button
            type="button"
            onClick={() => handleMove(1)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            다음
          </button>
          <h3 className="ml-2 text-base font-bold">{headerLabel}</h3>
          {loading && (
            <span className="text-xs text-slate-400">불러오는 중...</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 전체 / 가게부 / 일정표 필터 토글 */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
            {(
              [
                { key: 'all', label: '전체' },
                { key: 'budget', label: '가게부' },
                { key: 'schedule', label: '일정표' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilterMode(item.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  filterMode === item.key
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* 월별 / 주별 보기 토글 */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === 'month'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              월별
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === 'week'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              주별
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* 좌측: 달력 그리드 (드래그 선택 지원) */}
        <div className="select-none overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60">
            {WEEKDAYS.map((day, idx) => (
              <div
                key={day}
                className={`py-2.5 text-center text-xs font-semibold ${
                  idx === 0
                    ? 'text-rose-500'
                    : idx === 6
                      ? 'text-blue-500'
                      : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {day}
              </div>
            ))}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {Array.from({ length: Math.ceil(days.length / 7) }, (_, weekIdx) => {
              const weekDays = days.slice(weekIdx * 7, weekIdx * 7 + 7);
              const weekStartKey = formatDateKey(weekDays[0]);
              const weekEndKey = formatDateKey(weekDays[weekDays.length - 1]);
              const maxVisible = viewMode === 'month' ? 2 : 5;

              // 이 주에 걸치는 일정들을 시작일/길이 순으로 정렬
              const weekSegments = filteredEvents
                .filter(
                  (ev) => ev.start_date <= weekEndKey && ev.end_date >= weekStartKey
                )
                .map((ev) => {
                  const startCol =
                    ev.start_date <= weekStartKey
                      ? 0
                      : weekDays.findIndex(
                          (d) => formatDateKey(d) === ev.start_date
                        );
                  const endCol =
                    ev.end_date >= weekEndKey
                      ? 6
                      : weekDays.findIndex(
                          (d) => formatDateKey(d) === ev.end_date
                        );
                  return {
                    ev,
                    startCol: Math.max(0, startCol),
                    endCol: Math.max(0, endCol),
                    continuesFromPrev: ev.start_date < weekStartKey,
                    continuesToNext: ev.end_date > weekEndKey,
                  };
                })
                .sort((a, b) => {
                  if (a.startCol !== b.startCol) return a.startCol - b.startCol;
                  return b.endCol - b.startCol - (a.endCol - a.startCol);
                });

              // 레인(행) 배정: 겹치지 않는 일정은 같은 레인에 배치
              const lanes: Array<typeof weekSegments> = [];
              const laneOccupied: Array<boolean[]> = [];
              const hiddenCounts = Array(7).fill(0);

              for (const seg of weekSegments) {
                let placedLane = -1;
                for (let l = 0; l < lanes.length; l++) {
                  const occupied = laneOccupied[l];
                  let canPlace = true;
                  for (let c = seg.startCol; c <= seg.endCol; c++) {
                    if (occupied[c]) {
                      canPlace = false;
                      break;
                    }
                  }
                  if (canPlace) {
                    placedLane = l;
                    break;
                  }
                }
                if (placedLane === -1) {
                  placedLane = lanes.length;
                  lanes.push([]);
                  laneOccupied.push(Array(7).fill(false));
                }
                lanes[placedLane].push(seg);
                for (let c = seg.startCol; c <= seg.endCol; c++) {
                  laneOccupied[placedLane][c] = true;
                  if (placedLane >= maxVisible) {
                    hiddenCounts[c] += 1;
                  }
                }
              }

              const visibleLanes = lanes.slice(0, maxVisible);

              return (
                <div key={weekStartKey} className="relative">
                  {/* 날짜 셀 그리드 */}
                  <div className="grid grid-cols-7">
                    {weekDays.map((date, colIdx) => {
                      const dateKey = formatDateKey(date);
                      const isCurrentMonth =
                        date.getMonth() === currentDate.getMonth();
                      const isToday = dateKey === todayKey;
                      const isSelected = selectedDateSet.has(dateKey);
                      const dayEvents = filteredEvents.filter(
                        (ev) =>
                          dateKey >= ev.start_date && dateKey <= ev.end_date
                      );
                      const hasDiary = events.some(
                        (ev) =>
                          ev.category === 'diary' && ev.start_date === dateKey
                      );
                      const dayBudgetTotal = dayEvents.reduce(
                        (sum, ev) =>
                          ev.category === 'budget' && ev.amount > 0
                            ? sum + ev.amount
                            : sum,
                        0
                      );
                      const dayOfWeek = date.getDay();
                      const hiddenCount = hiddenCounts[colIdx];

                      return (
                        <div
                          key={dateKey}
                          role="button"
                          tabIndex={0}
                          onMouseDown={() => handleDateMouseDown(dateKey)}
                          onMouseEnter={() => handleDateMouseEnter(dateKey)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedDates([dateKey]);
                            }
                          }}
                          className={`flex cursor-pointer flex-col items-start justify-between border-r border-slate-100 p-2 text-left transition last:border-r-0 dark:border-slate-800 ${
                            viewMode === 'month' ? 'min-h-28' : 'min-h-52'
                          } ${
                            isSelected
                              ? 'bg-blue-50 ring-1 ring-inset ring-blue-400 dark:bg-blue-950/50 dark:ring-blue-600'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          } ${
                            viewMode === 'month' &&
                            !isCurrentMonth &&
                            !isSelected
                              ? 'bg-slate-50/60 text-slate-400 dark:bg-slate-950/40 dark:text-slate-600'
                              : ''
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <span
                              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                                isToday
                                  ? 'bg-blue-600 text-white'
                                  : dayOfWeek === 0
                                    ? 'text-rose-500'
                                    : dayOfWeek === 6
                                      ? 'text-blue-500'
                                      : ''
                              }`}
                            >
                              {date.getDate()}
                            </span>

                            <div className="flex min-w-0 items-center gap-1">
                              {dayBudgetTotal > 0 && (
                                <span className="truncate text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                                  {dayBudgetTotal.toLocaleString('ko-KR')}원
                                </span>
                              )}
                              {hasDiary && (
                                <span
                                  title="다이어리 작성됨"
                                  aria-label="다이어리 작성됨"
                                  className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-indigo-100 text-indigo-600 dark:bg-indigo-950/80 dark:text-indigo-300"
                                >
                                  <svg
                                    className="h-2.5 w-2.5"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
                                  </svg>
                                </span>
                              )}
                            </div>
                          </div>

                          {hiddenCount > 0 && (
                            <div className="px-1 text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                              ..{hiddenCount}건
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* 연결된 일정 바 오버레이 */}
                  {visibleLanes.length > 0 && (
                    <div className="pointer-events-none absolute inset-x-0 top-9 space-y-1">
                      {visibleLanes.map((lane, laneIdx) => (
                        <div key={laneIdx} className="grid grid-cols-7">
                          {lane.map((seg) => {
                            const {
                              ev,
                              startCol,
                              endCol,
                              continuesFromPrev,
                              continuesToNext,
                            } = seg;
                            const span = endCol - startCol + 1;
                            const colorClass =
                              ev.category === 'budget'
                                ? 'bg-blue-100/90 text-blue-700 dark:bg-blue-950/90 dark:text-blue-300'
                                : ev.category === 'schedule'
                                  ? 'bg-violet-100/90 text-violet-700 dark:bg-violet-950/90 dark:text-violet-300'
                                  : 'bg-indigo-100/90 text-indigo-700 dark:bg-indigo-950/90 dark:text-indigo-300';

                            return (
                              <div
                                key={`${ev.id}-${startCol}`}
                                style={{
                                  gridColumn: `${startCol + 1} / span ${span}`,
                                }}
                                className={`truncate px-1.5 py-0.5 text-[11px] font-medium ${colorClass} ${
                                  continuesFromPrev ? 'ml-0' : 'ml-1.5 rounded-l'
                                } ${
                                  continuesToNext ? 'mr-0' : 'mr-1.5 rounded-r'
                                }`}
                              >
                                {ev.title}
                                {ev.category === 'budget' && ev.amount > 0
                                  ? ` (${ev.amount.toLocaleString('ko-KR')}원)`
                                  : ''}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 우측: 선택된 날짜 목록 패널 및 (+) 등록 버튼 */}
        <aside className="flex max-h-[540px] flex-col rounded-2xl border border-slate-200 bg-white p-4 lg:h-[680px] lg:max-h-[680px] dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                선택된 날짜
              </p>
              <h4 className="truncate text-sm font-bold">{selectionLabel}</h4>
            </div>
            <div className="flex items-center gap-1.5">
              {selectedDates.length === 1 && (
                <button
                  type="button"
                  onClick={openDiaryModal}
                  title="다이어리"
                  aria-label="다이어리"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-600 transition hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4"
                  >
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                    <path d="M8 7h8" />
                    <path d="M8 11h8" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                onClick={openCreateModal}
                disabled={selectedDates.length === 0}
                title="항목 추가"
                aria-label="항목 추가"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-base font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                +
              </button>
            </div>
          </div>

          <div className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
            {selectedEvents.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400 dark:text-slate-500">
                등록된 항목이 없습니다.
                <br />
                우측 상단 (+) 버튼으로 추가하세요.
              </p>
            ) : (
              selectedEvents.map((ev) => {
                const dateRangeText =
                  ev.start_date === ev.end_date
                    ? ev.start_date
                    : `${ev.start_date} ~ ${ev.end_date}`;

                return (
                  <div
                    key={ev.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ev.category === 'schedule' && (
                          <input
                            type="checkbox"
                            checked={Boolean(ev.checked)}
                            onChange={async () => {
                              const nextChecked = ev.checked ? 0 : 1;
                              setEvents((prev) =>
                                prev.map((item) =>
                                  item.id === ev.id ? { ...item, checked: nextChecked } : item
                                )
                              );
                              await fetch(`/api/calendar/items/${ev.id}/checked`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                credentials: 'include',
                                body: JSON.stringify({ checked: nextChecked }),
                              });
                            }}
                            title="일정 완료 체크"
                            className="h-3.5 w-3.5 cursor-pointer rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                          />
                        )}
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            ev.category === 'budget'
                              ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-300'
                              : ev.category === 'schedule'
                                ? 'bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-300'
                                : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300'
                          }`}
                        >
                          {CATEGORY_LABEL[ev.category]}
                        </span>
                        <span className="text-[11px] font-medium text-slate-400">
                          {dateRangeText}
                        </span>
                      </div>
                      <p
                        className={`truncate font-semibold ${
                          ev.category === 'schedule' && ev.checked
                            ? 'text-slate-400 line-through dark:text-slate-500'
                            : 'text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {ev.title}
                        {ev.category === 'budget' && ev.amount > 0
                          ? ` · ${ev.amount.toLocaleString('ko-KR')}원`
                          : ''}
                      </p>
                      {ev.categories.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {ev.categories.map((cat) => (
                            <span
                              key={cat.id}
                              className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                            >
                              #{cat.name}
                            </span>
                          ))}
                        </div>
                      )}
                      {ev.memo && (
                        <p className="break-words text-slate-500 dark:text-slate-400">
                          {ev.memo}
                        </p>
                      )}
                    </div>

                    {/* 수정 / 삭제 아이콘 버튼 */}
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(ev)}
                        title="수정"
                        aria-label="수정"
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="h-3.5 w-3.5"
                        >
                          <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteEvent(ev.id)}
                        title="삭제"
                        aria-label="삭제"
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="h-3.5 w-3.5"
                        >
                          <path d="M3 6h18" />
                          <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                          <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h4 className="text-base font-bold">
                {category === 'diary'
                  ? diaryViewMode
                    ? '다이어리 조회'
                    : editingId
                      ? '다이어리 수정'
                      : '다이어리 등록'
                  : editingId
                    ? '항목 수정'
                    : '항목 등록'}
              </h4>
              <button
                type="button"
                onClick={closeModal}
                title="닫기"
                aria-label="닫기"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
              {category === 'diary' ? (
                diaryViewMode ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl" title={mood} aria-label={`기분: ${mood}`}>
                        {getMoodIcon(mood)}
                      </span>
                      <h5 className="text-base font-bold">{title}</h5>
                    </div>
                    <div
                      className="prose prose-sm max-w-none rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50"
                      dangerouslySetInnerHTML={{ __html: memo || '<p>내용 없음</p>' }}
                    />
                    {diaryMemo && (
                      <div className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700">
                        <p className="mb-1 font-semibold text-slate-500">메모</p>
                        <p className="break-words">{diaryMemo}</p>
                      </div>
                    )}
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setDiaryViewMode(false)}
                        className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        수정
                      </button>
                      <button
                        type="button"
                        onClick={closeModal}
                        className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        닫기
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                        날짜
                      </label>
                      <input
                        type="date"
                        required
                        value={modalStartDate}
                        disabled
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                        제목 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="오늘의 다이어리 제목"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                        기분
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {DIARY_MOODS.map((moodItem) => (
                          <button
                            key={moodItem.label}
                            type="button"
                            onClick={() => setMood(moodItem.label)}
                            title={moodItem.label}
                            aria-label={`기분: ${moodItem.label}`}
                            className={`flex h-9 w-9 items-center justify-center rounded-lg border text-lg ${
                              mood === moodItem.label
                                ? 'border-indigo-600 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950/60'
                                : 'border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {moodItem.icon}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                        내용 (CKEditor)
                      </label>
                      <CKEditor
                        editor={ClassicEditor}
                        data={memo}
                        config={{
                          licenseKey: 'GPL',
                          plugins: [Essentials, Paragraph, Heading, Alignment, Font, Bold, Italic, Underline, Strikethrough],
                          toolbar: ['heading', '|', 'fontSize', 'fontColor', 'fontBackgroundColor', '|', 'bold', 'italic', 'underline', 'strikethrough', '|', 'alignment'],
                        }}
                        onChange={(_event, editor) => setMemo(editor.getData())}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                        메모
                      </label>
                      <textarea
                        rows={3}
                        value={diaryMemo}
                        onChange={(e) => setDiaryMemo(e.target.value)}
                        placeholder="내용과 분리된 메모를 입력하세요"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                    {formError && (
                      <p className="text-xs font-medium text-rose-500">{formError}</p>
                    )}
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={closeModal}
                        className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        취소
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        {saving ? '저장 중...' : editingId ? '다이어리 수정 저장' : '다이어리 저장'}
                      </button>
                    </div>
                  </div>
                )
              ) : (
              <>
              {/* 구분 선택 (가게부 / 일정표) */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  구분
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { key: 'budget', label: '가게부' },
                      { key: 'schedule', label: '일정표' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleCategoryTypeChange(item.key)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        category === item.key
                          ? 'border-blue-600 bg-blue-50 text-blue-600 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 날짜 범위 직접 선택 (필수) */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    시작일 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={modalStartDate}
                    onChange={(e) => setModalStartDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    종료일 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={modalEndDate}
                    onChange={(e) => setModalEndDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  내용{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    category === 'budget'
                      ? '예: 점심 식비, 월급 등'
                      : '예: 팀 회의, 병원 예약 등'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              {category === 'budget' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    금액 (원) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={amountInput}
                    onChange={(e) =>
                      setAmountInput(formatAmountWithCommas(e.target.value))
                    }
                    placeholder="예: 12,000"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              )}

              {/* Select2 스타일 다중 카테고리 검색/선택/삭제 (선택) */}
              <div className="relative">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  카테고리 (선택 · 다중 선택)
                </label>
                <div className="space-y-2 rounded-xl border border-slate-200 p-2.5 dark:border-slate-700">
                  {/* 선택된 카테고리 칩 */}
                  {selectedCategoryIds.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {availableCategories
                        .filter((c) => selectedCategoryIds.includes(c.id))
                        .map((cat) => (
                          <span
                            key={cat.id}
                            className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-medium text-white"
                          >
                            {cat.name}
                            <button
                              type="button"
                              onClick={() => toggleCategoryId(cat.id)}
                              className="ml-0.5 rounded-full hover:bg-blue-700 px-1 text-[10px]"
                              title="선택 해제"
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                    </div>
                  )}

                  {/* 검색 및 드롭다운 토글 입력창 */}
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={categorySearch}
                      onFocus={() => setIsCategoryDropdownOpen(true)}
                      onChange={(e) => {
                        setCategorySearch(e.target.value);
                        setIsCategoryDropdownOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setIsCategoryDropdownOpen(false);
                        }
                      }}
                      placeholder={`${CATEGORY_LABEL[category]} 카테고리 검색...`}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setIsCategoryDropdownOpen((prev) => !prev)
                      }
                      className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      {isCategoryDropdownOpen ? '닫기 ▲' : '목록 ▼'}
                    </button>
                  </div>

                  {/* Select2 드롭다운 목록 */}
                  {isCategoryDropdownOpen && (
                    <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
                      {filteredCategories.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-slate-400">
                          검색된 {CATEGORY_LABEL[category]} 카테고리가 없습니다.
                        </div>
                      ) : (
                        filteredCategories.map((cat) => {
                          const active = selectedCategoryIds.includes(cat.id);
                          const inUse = (cat.usage_count ?? 0) > 0;
                          return (
                            <div
                              key={cat.id}
                              className="flex items-center justify-between border-b border-slate-100 px-2.5 py-1.5 text-xs last:border-b-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/70"
                            >
                              <button
                                type="button"
                                onClick={() => toggleCategoryId(cat.id)}
                                className="flex flex-1 items-center gap-2 text-left"
                              >
                                <span
                                  className={`inline-flex h-4 w-4 items-center justify-center rounded border text-[10px] ${
                                    active
                                      ? 'border-blue-600 bg-blue-600 text-white'
                                      : 'border-slate-300 dark:border-slate-600'
                                  }`}
                                >
                                  {active ? '✓' : ''}
                                </span>
                                <span className="font-medium text-slate-700 dark:text-slate-200">
                                  {cat.name}
                                </span>
                                {inUse && (
                                  <span className="text-[10px] text-slate-400">
                                    ({cat.usage_count}건)
                                  </span>
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={inUse}
                                onClick={() => void handleDeleteCategory(cat)}
                                title={
                                  inUse
                                    ? '이미 항목에 연결된 카테고리는 삭제할 수 없습니다.'
                                    : '카테고리 삭제'
                                }
                                className={`ml-2 rounded px-1.5 py-0.5 text-[11px] font-medium transition ${
                                  inUse
                                    ? 'cursor-not-allowed text-slate-300 dark:text-slate-600'
                                    : 'text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                                }`}
                              >
                                삭제
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* 새 카테고리 추가 */}
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddCategory();
                        }
                      }}
                      placeholder={`새 ${CATEGORY_LABEL[category]} 카테고리 추가`}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddCategory()}
                      className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      추가
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  메모 (선택)
                </label>
                <textarea
                  rows={2}
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="간단한 메모를 입력하세요"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              {formError && (
                <p className="text-xs font-medium text-rose-500">{formError}</p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? '저장 중...' : editingId ? '수정 저장' : '저장'}
                </button>
              </div>
              </>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
