import { useCallback, useEffect, useMemo, useState } from 'react';
import { CKEditor } from '@ckeditor/ckeditor5-react';
import {
  Bold,
  ClassicEditor,
  Essentials,
  Italic,
  Paragraph,
  Underline,
} from 'ckeditor5';
import 'ckeditor5/ckeditor5.css';

interface DiaryItem {
  id: number;
  diary_date: string;
  title: string;
  content: string;
  category: string;
  image_path: string;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const DIARY_CATEGORIES = ['일상', '감사', '여행', '감정', '메모'];

function formatDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 달력 형태로 일기를 조회하고 우측 패널에서 작성·조회·수정·삭제하는 나의 다이어리 화면 */
export function DiaryPage() {
  const [cursor, setCursor] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => formatDateKey(new Date()));
  const [items, setItems] = useState<DiaryItem[]>([]);
  const [loading, setLoading] = useState(false);

  // 우측 패널 모드: 기존 글이 있으면 view, 없으면 edit
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('일상');
  const [contentHtml, setContentHtml] = useState('');
  const [imagePath, setImagePath] = useState('');
  const [imageBase64, setImageBase64] = useState('');
  const [imageName, setImageName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const monthCells = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const start = new Date(year, month, 1 - startOffset);
    return Array.from({ length: 42 }, (_, idx) => {
      const d = new Date(start);
      d.setDate(start.getDate() + idx);
      return d;
    });
  }, [year, month]);

  const fetchMonthDiaries = useCallback(async () => {
    const startKey = formatDateKey(monthCells[0]);
    const endKey = formatDateKey(monthCells[monthCells.length - 1]);
    setLoading(true);
    try {
      const res = await fetch(`/api/diary?start=${startKey}&end=${endKey}`, {
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { items?: DiaryItem[] };
      setItems(data.items ?? []);
    } finally {
      setLoading(false);
    }
  }, [monthCells]);

  useEffect(() => {
    void fetchMonthDiaries();
  }, [fetchMonthDiaries]);

  const diaryByDate = useMemo(() => {
    const map = new Map<string, DiaryItem>();
    for (const item of items) {
      map.set(item.diary_date, item);
    }
    return map;
  }, [items]);

  const currentDiary = diaryByDate.get(selectedDate) ?? null;

  // 선택된 날짜가 바뀔 때 우측 패널 상태 동기화
  useEffect(() => {
    setError('');
    setImageBase64('');
    setImageName('');
    if (currentDiary) {
      setEditing(false);
      setTitle(currentDiary.title);
      setCategory(currentDiary.category || '일상');
      setContentHtml(currentDiary.content || '');
      setImagePath(currentDiary.image_path || '');
    } else {
      setEditing(true);
      setTitle('');
      setCategory('일상');
      setContentHtml('');
      setImagePath('');
    }
  }, [selectedDate, currentDiary]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageBase64(reader.result);
        setImageName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('제목을 입력하세요.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/diary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          diary_date: selectedDate,
          title: trimmedTitle,
          content: contentHtml,
          category,
          image_path: imagePath,
          imageBase64: imageBase64 || undefined,
          imageName: imageName || undefined,
        }),
      });
      const data = (await res.json()) as { item?: DiaryItem; error?: string };
      if (!res.ok || !data.item) {
        setError(data.error || '다이어리 저장에 실패했습니다.');
        return;
      }
      setTitle(data.item.title);
      setCategory(data.item.category || '일상');
      setContentHtml(data.item.content || '');
      setImagePath(data.item.image_path || '');
      setImageBase64('');
      setImageName('');
      await fetchMonthDiaries();
      setEditing(false);
    } catch {
      setError('서버와 통신할 수 없습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!currentDiary) return;
    const res = await fetch(`/api/diary/${currentDiary.id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (res.ok) {
      await fetchMonthDiaries();
    }
  };

  // 조회 화면의 수정 버튼을 누르면 기존 값이 그대로 채워진 입력 화면으로 전환
  const handleStartEdit = () => {
    if (!currentDiary) return;
    setTitle(currentDiary.title);
    setCategory(currentDiary.category || '일상');
    setContentHtml(currentDiary.content || '');
    setImagePath(currentDiary.image_path || '');
    setImageBase64('');
    setImageName('');
    setError('');
    setEditing(true);
  };

  // 수정 취소 시 조회 화면으로 돌아가며 기존 값은 다시 사용
  const handleCancelEdit = () => {
    if (!currentDiary) return;
    setTitle(currentDiary.title);
    setCategory(currentDiary.category || '일상');
    setContentHtml(currentDiary.content || '');
    setImagePath(currentDiary.image_path || '');
    setImageBase64('');
    setImageName('');
    setError('');
    setEditing(false);
  };

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* 좌측: 달력 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold">
            {year}년 {month + 1}월
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              이전
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCursor(now);
                setSelectedDate(formatDateKey(now));
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              오늘
            </button>
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              다음
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1.5">
              {w}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {monthCells.map((d) => {
            const key = formatDateKey(d);
            const isCurrentMonth = d.getMonth() === month;
            const isSelected = key === selectedDate;
            const entry = diaryByDate.get(key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedDate(key)}
                className={`flex min-h-[72px] flex-col items-start justify-between rounded-xl border p-2 text-left transition ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/50'
                    : 'border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                } ${isCurrentMonth ? '' : 'opacity-40'}`}
              >
                <span className="text-xs font-semibold">{d.getDate()}</span>
                {entry && (
                  <span className="w-full truncate rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
                    {entry.title}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {loading && (
          <p className="mt-2 text-right text-[11px] text-slate-400">불러오는 중...</p>
        )}
      </div>

      {/* 우측: 다이어리 View / Editor 패널 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <h4 className="text-base font-bold">{selectedDate} 다이어리</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {currentDiary && !editing ? '작성된 일기 보기' : '일기 작성 / 수정'}
            </p>
          </div>
          {currentDiary && !editing && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300"
              >
                다이어리 조회
              </button>
              <button
                type="button"
                onClick={handleStartEdit}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                수정
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/50"
              >
                삭제
              </button>
            </div>
          )}
        </div>

        {currentDiary && !editing ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              {currentDiary.category && (
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
                  {currentDiary.category}
                </span>
              )}
              <h5 className="text-lg font-bold">{currentDiary.title}</h5>
            </div>

            {currentDiary.image_path && (
              <img
                src={currentDiary.image_path}
                alt={currentDiary.title}
                className="max-h-60 w-full rounded-xl border border-slate-200 object-cover dark:border-slate-700"
              />
            )}

            <div
              className="prose prose-sm max-w-none rounded-xl bg-slate-50 p-4 text-sm text-slate-700 dark:bg-slate-800/50 dark:text-slate-200"
              dangerouslySetInnerHTML={{ __html: currentDiary.content || '<p>내용 없음</p>' }}
            />
          </div>
        ) : (
          <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                제목
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="오늘의 제목을 입력하세요"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                카테고리
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
              >
                {DIARY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                내용 (CKEditor)
              </label>
              <CKEditor
                editor={ClassicEditor}
                data={contentHtml}
                config={{
                  licenseKey: 'GPL',
                  plugins: [Essentials, Paragraph, Bold, Italic, Underline],
                  toolbar: ['bold', 'italic', 'underline', 'undo', 'redo'],
                }}
                onChange={(_event, editor) => setContentHtml(editor.getData())}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                사진 추가 (upload-images)
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-blue-600 hover:file:bg-blue-100 dark:file:bg-blue-950 dark:file:text-blue-400"
              />
              {(imageBase64 || imagePath) && (
                <img
                  src={imageBase64 || imagePath}
                  alt="미리보기"
                  className="mt-2 max-h-40 w-full rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                />
              )}
            </div>

            {error && <p className="text-xs font-medium text-rose-500">{error}</p>}

            <div className="flex justify-end gap-2 pt-2">
              {currentDiary && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  취소
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving
                  ? '저장 중...'
                  : currentDiary
                    ? '다이어리 수정 완료'
                    : '다이어리 추가'}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
