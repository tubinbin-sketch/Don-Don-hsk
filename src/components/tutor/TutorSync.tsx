import React, { useState } from 'react';
import { CloudCheck, CloudOff, RefreshCw, Smartphone } from 'lucide-react';
import { retrySync, useSyncStatus } from '../../utils/journeyStore';
import { currentFirebaseUid } from '../../firebaseClient';
import { applyTutorProgress } from '../../utils/tutorProgress';

export function TutorSync({ scope }: { scope: string }) {
  const status = useSyncStatus();
  const [confirm, setConfirm] = useState(false);
  const [failed, setFailed] = useState(false);
  const signedIn = Boolean(currentFirebaseUid());
  const saved = signedIn && status === 'saved';
  return <div className="tutor-sync">
    <div role="status">
      {!signedIn ? <><Smartphone size={16}/> Lưu trên máy này</> : saved ?
        <><CloudCheck size={16}/> Đã đồng bộ với tài khoản</> : status === 'retry' ?
          <><CloudOff size={16}/> Chưa đồng bộ <button type="button" onClick={retrySync}>Thử lại</button></> :
          <><RefreshCw size={16}/> Đang đồng bộ…</>}
    </div>
    <details onToggle={event => { if (!event.currentTarget.open) setConfirm(false); }}>
      <summary>Quản lý lịch sử gia sư</summary>
      <p>Gia sư nhớ cấp HSK, ngày thi bạn đặt, tối đa 100 lượt ôn từ, 96 lượt luyện âm và 18 lần thi thử. Lịch sử này không lưu câu tự viết, phản hồi AI hay bản ghi âm.</p>
      {signedIn && <p>Vị trí buổi học hôm nay được đồng bộ trong ngày. Bạn có thể học tiếp trên thiết bị khác có cùng bộ từ.</p>}
      <p>{signedIn ? 'Khi có mạng, các thiết bị dùng chung tài khoản sẽ cập nhật lúc mở hoặc quay lại trang.' :
        'Bạn đang học với tư cách khách. Dữ liệu này không tự chuyển sang tài khoản khi đăng nhập.'}</p>
      {!confirm ? <button type="button" onClick={() => setConfirm(true)}>Đặt lại lịch sử gia sư</button> :
        <div>
          <p>{signedIn ? 'Xóa lịch sử gia sư và vị trí buổi học trên mọi thiết bị của tài khoản khi đồng bộ?' : 'Xóa lịch sử gia sư trên máy này?'} Ngày thi và lịch luyện âm cũng sẽ bị xóa. Các thẻ Flashcard và điểm cao vẫn được giữ.</p>
          <div className="tutor-actions">
            <button type="button" onClick={() => setConfirm(false)}>Hủy</button>
            <button type="button" onClick={() => {
              const ok = applyTutorProgress(scope, { clearedAt: Date.now() });
              setFailed(!ok);
              if (ok) setConfirm(false);
            }}>Xác nhận xóa</button>
          </div>
          {failed && <p role="alert">Chưa xóa được. Vui lòng thử lại.</p>}
        </div>}
    </details>
  </div>;
}
