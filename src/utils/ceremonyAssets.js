import taegeukgiUrl from '../assets/ceremony/taegeukgi.svg';
import salutePledgeUrl from '../assets/ceremony/salute_pledge.mp3';
import saluteNoPledgeUrl from '../assets/ceremony/salute_no_pledge.mp3';
import anthemV1Url from '../assets/ceremony/anthem_v1.mp3';
import silenceUrl from '../assets/ceremony/silence.mp3';
import entranceUrl from '../assets/ceremony/entrance.mp3';
import exitUrl from '../assets/ceremony/exit.mp3';
import awardsBgmUrl from '../assets/ceremony/awards_bgm.mp3';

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

// 장표 송출 모드용 현장 행사 진행 음원 (오케스트라 팡파레 등장 · 축하 퇴장 · 시상식 배경음악)
export const EVENT_CUE_TRACKS = [
  {
    id: 'entrance',
    label: '등장 음원 (입장 팡파레)',
    shortLabel: '등장 음원',
    badge: '내빈 · 수상자 입장',
    defaultLoop: false,
    accent: '#2563EB',
    url: entranceUrl,
  },
  {
    id: 'exit',
    label: '퇴장 음원 (축하 행진)',
    shortLabel: '퇴장 음원',
    badge: '박수 · 퇴장',
    defaultLoop: false,
    accent: '#0F9D58',
    url: exitUrl,
  },
  {
    id: 'awards_bgm',
    label: '시상식 배경음악 (BGM)',
    shortLabel: '시상식 BGM',
    badge: '표창 · 기념촬영 · 자동반복',
    defaultLoop: true,
    accent: '#EA4335',
    url: awardsBgmUrl,
  },
];
