// express module 불러오기
const express = require('express');

// 라우터 생성
const router = express.Router();

// 로그인 유무로 게시판 라우터 실행하기
router.use((req, res, next) => {
    const userid = req.session.userid
    if(!userid){
        res.render('login_required');
    }else{
        next();
    }
});

// 라우팅 설정
router.route('/write')
    .get((req, res) => {
        const userid = req.session.userid;
        res.render('write', {curr_user : userid});
    })
    .post(async (req, res) => {
        // post data 가져오기
        const { userid } = req.session; //user 직접 작성하는 것이 아니니, 세션에서 가져와야 함
        const { title, content } = req.body;
        if (!userid || !title || !content) {
            return res.status(400).send('필수값이 입력되지 않았습니다.');
        }
        // mysql 연결 불러오기
        let dbConn = require('../db/dbConnect');
        // 글 등록
        try {
            let sql = `insert into board values(NULL, '${userid}', '${title}', '${content}', 0, now(), '')`;
            let [results] = await dbConn.query(sql);
            console.log('글쓰기 성공: ', results);
            return res.render('write_res', { error: false });
        } catch (err) {
            console.error('쿼리 실행 오류 발생 : ', err);
            return res.status(400).send('쿼리 실행 오류');
        }
    });

// 리스트 페이지
router.route('/list{/*page}') // 선택적 파라미터로 page 값 받기
    .get(async (req, res) => {
        let page = req.params.page || 0; // page가 없으면 0
        const userid = req.session.userid;
        // db 연결
        let dbConn = require('../db/dbConnect');
        // 전체 글의 수 확인
        let totalCount = 0; // 전체 글 수
        let pageCount = 5; // 페이지당 글 수
        let totalPage = 0; // 전체 페이지 수
        let offset = 0; // 페이지의 첫 글의 위치
        try {
            let sql = 'select count(*) as cnt from board'; // 전체 레코드 수 조회
            let [results] = await dbConn.query(sql);
            totalCount = results[0].cnt;
            totalPage = Math.ceil(totalCount / pageCount);
            if (page < 0) page = 0;
            if (page >= totalPage) page = totalPage - 1;
            offset = page * pageCount;
        } catch (err) {
            console.error('전체 글 개수 조회 오류 : ', err);
            return res.status(400).send('게시판 목록 조회 오류');
        }
        //해당 페이지의 글 목록 조회
        try {
            // let sql = `select * from board order by idx desc limit ${offset}, ${pageCount}`;
            let sql = `select idx, userid, title, reg_date, hit from board order by idx desc limit ${offset}, ${pageCount}`;
            let [rows] = await dbConn.query(sql);
            return res.render('list', { rows: rows, page: page, totalPage: totalPage, curr_user : userid });
        } catch (err) {
            console.error(`${page} 페이지 글목록 조회 오류`, err);
            return res.status(400).send('게시판 목록 조회 오류');
        }
    })

// 글 보기
router.route('/view/:idx')
    .get(async (req, res) => {
        // 글번호 파라미터 받기
        let idx = req.params.idx;
        let page = req.query.page; // 다시 원래 페이지로 돌아가기 위해 받는 파라미터
        const userid = req.session.userid; //수정, 삭제를 위한 userid값 받아오기(현재 로그인된 user의 ID)

        // db 변경
        let dbConn = require('../db/dbConnect');

        function nl2br(str) {
            if (typeof str != 'string') return str;
            return str.replace(/\n/g, '<br>');
        }

        try {
            // 해당 값 불러오기
            let sql = `select * from board where idx = ${idx}`;
            let [rows] = await dbConn.query(sql);
            if (rows.length == 0) return res.status(400).send('게시글이 존재하지 않습니다');
            // 개행 처리
            rows[0].content = nl2br(rows[0].content);
            //조회수 증가
            if (rows[0].userid !== userid){
                let update = `update board set hit = hit+1 where idx = ${idx}`;
                await dbConn.query(update);
                rows[0].hit += 1;
            }

            return res.render('view', { row: rows[0], page: page, curr_user : userid}); //내가 고른 글의 id와 페이지, 그리고 현재 로그인된 USER의 ID값이 넘어감
        } catch (err) {
            console.error(`${idx} 번호 글 조회 오류`, err);
            return res.status(400).send('게시판 목록 조회 오류');
        }
    })

// 글 수정
router.route('/edit/:idx')
    .get(async (req, res) => {
        // 글번호 파라미터 받기
        let idx = req.params.idx;
        let userid = req.session.userid;

        // db 변경
        let dbConn = require('../db/dbConnect');

        try {
            // 해당 값 불러오기
            let sql = `select * from board where idx = ${idx}`;
            let [rows] = await dbConn.query(sql);
            if (rows.length == 0) return res.status(400).send('게시글이 존재하지 않습니다');
            return res.render('edit', { row: rows[0], curr_user : userid});
        } catch (err) {
            console.error(`${idx} 번호 글 조회 오류`, err);
            return res.status(400).send('게시판 목록 조회 오류');
        }
    })
    .post(async (req, res) => {
        let idx = req.params.idx;
        // post data 가져오기
        let { userid } = req.session;
        let { title, content } = req.body;
        if (!userid || !title || !content) {
            return res.status(400).send('필수 값이 입력되지 않았습니다.');
        }
        // db 연결
        let dbConn = require('../db/dbConnect');

        try {
            // 글 수정 쿼리
            let sql = `update board set title = '${title}', content = '${content}' where idx = ${idx} and userid = '${userid}'`;
            let [results] = await dbConn.query(sql);
            //result.affectedRows를 이용해 최종 검사
            if(results.affectedRows === 1){
                return res.render('edit_res', { error: false });
            }else{
                return res.render('edit_res', { error: true });
            }
        } catch (err) {
            console.error('update 쿼리 오류', err);
            return res.render('edit_res', { error: true });
        }
    });

router.route('/del/:idx')
    .get(async (req, res) => {
        let idx = req.params.idx;
        let userid = req.session.userid;

        // db 연결
        let dbConn = require('../db/dbConnect');

        try {
            // 해당 값 불러오기
            let sql = `select * from board where idx = ${idx}`;
            let [rows] = await dbConn.query(sql);
            if (rows.length == 0) return res.status(400).send('게시글이 존재하지 않습니다');
            return res.render('del', { row: rows[0], curr_user : userid});
        } catch (err) {
            console.error(`${idx} 번호 글 조회 오류`, err);
            return res.status(400).send('게시판 목록 조회 오류');
        }
    })
    .post(async (req, res) => {
        let idx = req.params.idx;
        let userid = req.session.userid;
        // db 연결
        let dbConn = require('../db/dbConnect');
        try {
            let sql = `delete from board where idx = ${idx} and userid = '${userid}'`;
            let [results] = await dbConn.query(sql);
            if(results.affectedRows === 1){
                return res.render('del_res', { error: false });
            }else{
                return res.render('del_res', { error: true});
            }
        } catch(err) {
            console.error('delete 쿼리 오류', err);
            return res.render('del_res', { error: true });
        }
    });

//모듈 내보내기
module.exports = router;