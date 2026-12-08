import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db } from '../packages/database/client';
import { seal } from '../packages/config/security';
export const titles = [
  {
    slug: 'chuyen-tau-cuoi',
    title: 'Chuyến tàu cuối',
    originalTitle: 'The last train',
    description:
      'Một chuyến tàu muộn đưa người lữ khách qua thành phố. Phim minh họa dùng clip thử nghiệm tự tạo 12 giây, dành cho demo mở khóa nội dung.',
    genre: 'Phiêu lưu',
    kind: 'MOVIE',
    image: 'city',
  },
  {
    slug: 'hen-ngay-nang',
    title: 'Hẹn ngày nắng',
    originalTitle: 'A sunny promise',
    description:
      'Một lời hẹn giữa mùa thu yên tĩnh. Phim minh họa dùng clip thử nghiệm tự tạo 12 giây, dành cho demo mở khóa nội dung.',
    genre: 'Tình cảm',
    kind: 'MOVIE',
    image: 'autumn',
  },
  {
    slug: 'bi-mat-duoi-bien',
    title: 'Bí mật dưới biển',
    originalTitle: 'Secrets of the sea',
    description:
      'Theo dấu những con sóng tìm câu chuyện của biển. Phim minh họa dùng clip thử nghiệm tự tạo 12 giây, dành cho demo mở khóa nội dung.',
    genre: 'Phiêu lưu',
    kind: 'MOVIE',
    image: 'ocean',
  },
  {
    slug: 'hanh-trinh-binh-minh',
    title: 'Hành trình bình minh',
    originalTitle: 'Chasing the first light',
    description:
      'Băng qua những dãy núi chìm trong sương, một người trẻ lên đường tìm lại những điều giản dị đã bỏ quên. Một chuyến đi về phía ánh sáng và về với chính mình.',
    genre: 'Phiêu lưu',
    kind: 'SERIES',
    image: 'mountain',
  },
  {
    slug: 'nhung-ngay-xanh',
    title: 'Những ngày xanh',
    originalTitle: 'The summer we remember',
    description:
      'Một mùa hè bình yên, một lời hẹn chưa nói. Giữa màu xanh của núi rừng, những người bạn gặp lại nhau và viết tiếp câu chuyện tuổi trẻ.',
    genre: 'Tình cảm',
    kind: 'MOVIE',
    image: 'forest',
  },
  {
    slug: 'thanh-pho-khong-ngu',
    title: 'Thành phố không ngủ',
    originalTitle: 'After midnight',
    description:
      'Khi thành phố lên đèn, những câu chuyện nhỏ bắt đầu. Theo chân một nhiếp ảnh gia khám phá vẻ đẹp của cuộc sống về đêm.',
    genre: 'Tài liệu',
    kind: 'MOVIE',
    image: 'city',
  },
  {
    slug: 'phia-ben-kia-bien',
    title: 'Phía bên kia biển',
    originalTitle: 'Beyond the blue',
    description:
      'Hành trình khám phá những bờ biển vắng, nơi tiếng sóng kể câu chuyện về những người luôn hướng ra khơi.',
    genre: 'Phiêu lưu',
    kind: 'MOVIE',
    image: 'ocean',
  },
  {
    slug: 'mien-ky-uc',
    title: 'Miền ký ức',
    originalTitle: 'Where memories live',
    description:
      'Trở về con đường cũ, một cô gái tìm thấy những lá thư chưa từng được gửi. Câu chuyện về gia đình và sự kết nối qua thời gian.',
    genre: 'Gia đình',
    kind: 'MOVIE',
    image: 'autumn',
  },
  {
    slug: 'duoi-bau-troi-sao',
    title: 'Dưới bầu trời sao',
    originalTitle: 'A sky full of stories',
    description:
      'Trong chuyến cắm trại giữa núi rừng, những người xa lạ chia sẻ ước mơ dưới bầu trời sao. Mỗi ngôi sao là một câu chuyện.',
    genre: 'Tài liệu',
    kind: 'SERIES',
    image: 'stars',
  },
];
async function main() {
  for (const name of ['USER', 'ADMIN'])
    await db.role.upsert({ where: { name }, create: { name }, update: {} });
  for (const roleName of ['ADMIN', 'USER']) {
    const email = process.env[`SEED_${roleName}_EMAIL`]!;
    const password = process.env[`SEED_${roleName}_PASSWORD`]!;
    if (!email || !password || password.startsWith('GENERATE')) throw new Error('Run setup first');
    await db.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        name: roleName === 'ADMIN' ? 'Quản trị viên' : 'Bạn của ComNgon',
        passwordHash: await bcrypt.hash(password, 12),
        roleName,
        totpPendingSecret: roleName === 'ADMIN' ? seal(process.env.SEED_ADMIN_TOTP!) : null,
      },
    });
  }
  for (const item of titles) {
    const { genre, image, ...movie } = item;
    const m = await db.movie.upsert({
      where: { slug: item.slug },
      update: {},
      create: {
        ...movie,
        year: 2026,
        country: 'Việt Nam',
        cast: 'Bộ sưu tập minh họa ComNgon',
        poster: `/art/${image}.jpg`,
        backdrop: `/art/${image}.jpg`,
        featured: item.slug === 'hanh-trinh-binh-minh',
        demo: true,
        published: false,
        genres: {
          create: {
            genre: { connectOrCreate: { where: { name: genre }, create: { name: genre } } },
          },
        },
        seasons: { create: { number: 1, title: 'Mùa 1' } },
      },
    });
    const season = await db.season.findFirstOrThrow({ where: { movieId: m.id } });
    await db.episode.upsert({
      where: { seasonId_number: { seasonId: season.id, number: 1 } },
      update: {},
      create: {
        movieId: m.id,
        seasonId: season.id,
        number: 1,
        title: item.kind === 'MOVIE' ? 'Bản demo — 12 giây' : 'Tập 1 — Khởi đầu',
      },
    });
  }
  const series = await db.movie.findMany({
    where: { demo: true, kind: 'SERIES' },
    include: { seasons: true },
  });
  for (const m of series) {
    const season = m.seasons[0];
    await db.episode.upsert({
      where: { seasonId_number: { seasonId: season.id, number: 2 } },
      update: {},
      create: { movieId: m.id, seasonId: season.id, number: 2, title: 'Tập 2 — Tiếp bước' },
    });
  }
  console.log(
    'Seeded 2 demo accounts and 9 illustrative catalog entries. Series have 2 episodes. No viewing rights granted; new drafts remain unpublished.',
  );
}
main().finally(() => db.$disconnect());
