import taegeukgiUrl from '../assets/ceremony/taegeukgi.svg';
import salutePledgeUrl from '../assets/ceremony/salute_pledge.mp3';
import saluteNoPledgeUrl from '../assets/ceremony/salute_no_pledge.mp3';
import anthemV1Url from '../assets/ceremony/anthem_v1.mp3';
import silenceUrl from '../assets/ceremony/silence.mp3';

export { taegeukgiUrl };

// 행정안전부 국가상징·국민의례 공식 무료 배포 음원 (KBS교향악단 연주 · 비영리 공익 행사용)
export const CEREMONY_TRACKS = [
  {
    id: 'salute_pledge',
    label: '국기에 대한 경례 (맹세문 포함)',
    shortLabel: '경례 (맹세문)',
    url: salutePledgeUrl,
  },
  {
    id: 'salute_no_pledge',
    label: '국기에 대한 경례 (맹세문 없음)',
    shortLabel: '경례 (반주만)',
    url: saluteNoPledgeUrl,
  },
  {
    id: 'anthem_v1',
    label: '애국가 제창 (1절)',
    shortLabel: '애국가 1절',
    url: anthemV1Url,
  },
  {
    id: 'silence',
    label: '순국선열에 대한 묵념',
    shortLabel: '묵념곡',
    url: silenceUrl,
  },
];
