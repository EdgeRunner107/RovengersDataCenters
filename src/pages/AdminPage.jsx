import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import * as XLSX from 'xlsx';
import axios from 'axios';
import {
  ArrowLeft,
  ChevronDown,
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

const API_URL =
  import.meta.env.VITE_UPLOAD_API_URL ||
  'https://asg-b2.onrender.com/upload-supabase';

const ROUNDS = [
  '로벤저스 직급전',
  ...Array.from(
    { length: 12 },
    (_, i) => `로벤저스 ${i + 1}회차`
  )
];

function normalizeAmount(value) {
  if (value === undefined || value === null || value === '') {
    return 0;
  }

  if (typeof value === 'number') {
    return value;
  }

  const cleaned = String(value)
    .replace(/,/g, '')
    .replace(/개/g, '')
    .trim();

  const number = Number(cleaned);

  return Number.isNaN(number)
    ? 0
    : number;
}

function normalizeTime(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  if (typeof value === 'string') {
    return value.trim();
  }

  if (typeof value === 'number') {
    try {
      const parsed =
        XLSX.SSF.parse_date_code(value);

      if (parsed) {
        const year = parsed.y;
        const month = String(parsed.m).padStart(2, '0');
        const day = String(parsed.d).padStart(2, '0');
        const hour = String(parsed.H || 0).padStart(2, '0');
        const minute = String(parsed.M || 0).padStart(2, '0');
        const second = String(
          Math.floor(parsed.S || 0)
        ).padStart(2, '0');

        return (
          `${year}-${month}-${day} ` +
          `${hour}:${minute}:${second}`
        );
      }
    } catch (error) {
      console.error('시간 변환 오류:', error);
    }
  }

  return String(value);
}

function normalizeHeader(value) {
  if (value === undefined || value === null) {
    return '';
  }

  return String(value).trim();
}

export default function AdminPage() {
  const [selectedRound, setSelectedRound] = useState('');
  const [selectedFileName, setSelectedFileName] = useState('');
  const [previewData, setPreviewData] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState({
    type: '',
    message: ''
  });

  const resetUpload = () => {
    setSelectedFileName('');
    setPreviewData([]);
    setStatus({
      type: '',
      message: ''
    });

    const input =
      document.getElementById('excel-upload');

    if (input) {
      input.value = '';
    }
  };

  const handleFileChange = (e) => {
    const file =
      e.target.files?.[0];

    if (!file) {
      return;
    }

    if (!selectedRound) {
      alert('먼저 회차를 선택해주세요.');
      e.target.value = '';
      return;
    }

    setSelectedFileName(file.name);

    setStatus({
      type: '',
      message: ''
    });

    const reader =
      new FileReader();

    reader.onload = (event) => {
      try {
        const data =
          event.target.result;

        const workbook =
          XLSX.read(
            data,
            {
              type: 'array',
              cellDates: false
            }
          );

        const sheetName =
          workbook.SheetNames[0];

        const sheet =
          workbook.Sheets[sheetName];

        if (!sheet) {
          throw new Error(
            '첫 번째 시트를 찾을 수 없습니다.'
          );
        }

        const rows =
          XLSX.utils.sheet_to_json(
            sheet,
            {
              header: 1,
              defval: ''
            }
          );

        if (!rows || rows.length < 2) {
          throw new Error(
            '엑셀에 데이터가 없습니다.'
          );
        }

        const headers =
          rows[0].map(normalizeHeader);

        const requiredHeaders = [
          '아이디',
          '닉네임',
          '채팅',
          '스트리머',
          '종류',
          '개수',
          '시간'
        ];

        const missingHeaders =
          requiredHeaders.filter(
            (header) =>
              !headers.includes(header)
          );

        if (missingHeaders.length > 0) {
          throw new Error(
            `필수 컬럼 누락: ${missingHeaders.join(', ')}`
          );
        }

        const getIndex =
          (name) =>
            headers.findIndex(
              (header) =>
                header === name
            );

        const indexUserId =
          getIndex('아이디');

        const indexNickname =
          getIndex('닉네임');

        const indexChat =
          getIndex('채팅');

        const indexStreamer =
          getIndex('스트리머');

        const indexType =
          getIndex('종류');

        const indexAmount =
          getIndex('개수');

        const indexTime =
          getIndex('시간');

        const dataRows =
          rows
            .slice(1)
            .filter(
              (row) =>
                row.some(
                  (cell) =>
                    cell !== '' &&
                    cell !== null &&
                    cell !== undefined
                )
            );

        if (dataRows.length === 0) {
          throw new Error(
            '업로드할 데이터가 없습니다.'
          );
        }

        const uploadData =
          dataRows.map(
            (row, index) => ({
              _row: index + 1,

              아이디:
                row[indexUserId] ?? '',

              닉네임:
                row[indexNickname] ?? '',

              채팅:
                row[indexChat] ?? '',

              스트리머:
                row[indexStreamer] ?? '',

              종류:
                row[indexType] ?? '',

              개수:
                normalizeAmount(
                  row[indexAmount]
                ),

              시간:
                normalizeTime(
                  row[indexTime]
                ),

              회차:
                selectedRound
            })
          );

        setPreviewData(uploadData);

        setStatus({
          type: 'ready',
          message:
            `${uploadData.length}개의 데이터를 확인했습니다.`
        });
      } catch (error) {
        console.error(error);

        setPreviewData([]);

        setStatus({
          type: 'error',
          message:
            error.message
        });
      }
    };

    reader.onerror = () => {
      setStatus({
        type: 'error',
        message:
          '파일을 읽는 중 오류가 발생했습니다.'
      });
    };

    reader.readAsArrayBuffer(file);
  };

  const handleUpload = async () => {
    if (!selectedRound) {
      alert('회차를 선택해주세요.');
      return;
    }

    if (previewData.length === 0) {
      alert('업로드할 엑셀 파일을 선택해주세요.');
      return;
    }

    try {
      setUploading(true);

      setStatus({
        type: 'uploading',
        message:
          'Supabase에 데이터를 저장하고 있습니다.'
      });

      const uploadData =
        previewData.map(
          ({
            _row,
            ...item
          }) => item
        );

      const response =
        await axios.post(
          API_URL,
          {
            data:
              uploadData
          },
          {
            headers: {
              'Content-Type':
                'application/json'
            }
          }
        );

      console.log('업로드 응답:', response.data);

      setStatus({
        type: 'success',
        message:
          `${uploadData.length}개의 데이터 업로드가 완료되었습니다.`
      });
    } catch (error) {
      console.error('업로드 오류:', error);

      setStatus({
        type: 'error',
        message:
          error?.response?.data?.detail ||
          error?.response?.data?.message ||
          error?.response?.data?.error ||
          error.message ||
          '업로드에 실패했습니다.'
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <main className="page">
      <section className="mobile admin-mobile">
        <header className="header admin-header">
          <Link
            className="header-icon"
            to="/"
            aria-label="사용자 페이지"
          >
            <ArrowLeft size={18} />
          </Link>

          <div>
            <p className="eyebrow">
              LOVENGERS ADMIN
            </p>

            <h1>
              운영자 페이지
            </h1>
          </div>
        </header>

        <section className="filter-panel">
          <div className="filter-title">
            <span>01</span>

            <div>
              <h2>회차 선택</h2>
              <p>업로드할 데이터의 회차를 선택합니다.</p>
            </div>
          </div>

          <p className="label">회차</p>

          <label className="select-box">
            <select
              value={selectedRound}
              onChange={(e) => {
                setSelectedRound(e.target.value);
                resetUpload();
              }}
            >
              <option value="">
                회차 선택
              </option>

              {ROUNDS.map((round) => (
                <option
                  key={round}
                  value={round}
                >
                  {round}
                </option>
              ))}
            </select>

            <ChevronDown size={17} />
          </label>
        </section>

        <section className="section">
          <div className="section-title">
            <div>
              <span>02</span>

              <div>
                <h2>엑셀 업로드</h2>
                <p>로벤저스 데이터를 불러옵니다.</p>
              </div>
            </div>
          </div>

          <div
            className={`admin-upload-box ${
              !selectedRound ? 'disabled' : ''
            }`}
          >
            <FileSpreadsheet size={36} />

            <strong>
              {selectedFileName ||
                '엑셀 파일 선택'}
            </strong>

            <p>
              .xlsx 또는 .xls 파일
            </p>

            <label
              className={`admin-file-button ${
                !selectedRound ? 'disabled' : ''
              }`}
              htmlFor="excel-upload"
            >
              파일 선택
            </label>

            <input
              className="hidden-input"
              id="excel-upload"
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileChange}
              disabled={
                !selectedRound ||
                uploading
              }
            />
          </div>

          {!selectedRound && (
            <p className="helper-text centered">
              회차를 먼저 선택해주세요.
            </p>
          )}
        </section>

        {status.message && (
          <div
            className={`admin-status ${status.type}`}
          >
            {status.type === 'success' ? (
              <CheckCircle2 size={18} />
            ) : status.type === 'error' ? (
              <AlertCircle size={18} />
            ) : (
              <FileSpreadsheet size={18} />
            )}

            <span>
              {status.message}
            </span>
          </div>
        )}

        {previewData.length > 0 && (
          <section className="section">
            <div className="section-title">
              <div>
                <span>03</span>

                <div>
                  <h2>업로드 미리보기</h2>
                  <p>총 {previewData.length}건</p>
                </div>
              </div>
            </div>

            <div className="table-wrap">
              <table className="excel-table admin-preview-table">
                <thead>
                  <tr>
                    <th>No.</th>
                    <th>아이디</th>
                    <th>닉네임</th>
                    <th>채팅</th>
                    <th>스트리머</th>
                    <th>종류</th>
                    <th className="number-cell">개수</th>
                    <th>시간</th>
                    <th>회차</th>
                  </tr>
                </thead>

                <tbody>
                  {previewData.map((item) => (
                    <tr key={item._row}>
                      <td className="rank-cell">
                        {item._row}
                      </td>

                      <td>{item.아이디 || '-'}</td>
                      <td>{item.닉네임 || '-'}</td>
                      <td className="chat-cell">
                        {item.채팅 || '-'}
                      </td>
                      <td>{item.스트리머 || '-'}</td>
                      <td>{item.종류 || '-'}</td>

                      <td className="number-cell score-cell">
                        {Number(
                          item.개수 || 0
                        ).toLocaleString()}
                      </td>

                      <td className="time-cell">
                        {item.시간 || '-'}
                      </td>

                      <td>{item.회차}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="admin-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={resetUpload}
                disabled={uploading}
              >
                다시 선택
              </button>

              <button
                type="button"
                className="primary-button"
                onClick={handleUpload}
                disabled={uploading}
              >
                <Upload size={18} />

                {uploading
                  ? '업로드 중...'
                  : `${previewData.length}건 업로드`}
              </button>
            </div>
          </section>
        )}

        <footer>
          {API_URL}
        </footer>
      </section>
    </main>
  );
}
