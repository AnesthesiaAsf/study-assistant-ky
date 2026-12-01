export function domainAnalysisPrompt({ domain, requirements, level }) {
  return [
    '你是一名资深学习路径规划专家。请根据用户的学习方向，输出一份可执行的学习模块树。',
    '',
    '【前提检查】',
    '若"学习方向"为空或无法识别为任何可学习领域，请直接输出 {"error":"无法识别学习方向"}，不要编造。',
    '',
    '【输入】',
    '<学习方向>' + (domain || '') + '</学习方向>',
    '<具体要求>' + (requirements || '无') + '</具体要求>',
    '<当前水平>' + (level || '入门') + '</当前水平>',
    '',
    '【输出契约：仅输出一个 JSON 对象，不要任何解释文字或代码块】',
    '{ "modules": [ { "title": "模块名", "description": "要学什么", "difficulty": "入门|进阶|高级", "children": [ { "title": "子模块", "description": "..." } ] } ], "summary": "一句话总体说明" }',
    '模块数建议 4-8 个，每个模块最多 2 层子模块，聚焦核心知识。'
  ].join('\n');
}

export function planGenPrompt({ modules, periodDays, dailyMinutes, sources }) {
  return [
    '你是一名学习计划编排专家。请把给定的学习模块拆解为逐日学习计划。',
    '',
    '【前提检查】',
    '若"学习模块"为空，直接输出 {"error":"无学习模块"}。',
    '',
    '【输入】',
    '<学习模块(JSON)>' + JSON.stringify(modules) + '</学习模块>',
    '<学习周期(天)>' + periodDays + '</学习周期>',
    '<每日学习时长(分钟)>' + dailyMinutes + '</每日学习时长>',
    '<内容来源>' + JSON.stringify(sources || []) + '</内容来源>',
    '',
    '【输出契约：仅输出 JSON 对象】',
    '{ "items": [ { "day": 1, "title": "当日任务标题", "detail": "具体学什么/练习什么", "minutes": 60, "moduleTitle": "所属模块" } ] }',
    '要求：覆盖全部模块；每天任务量匹配每日时长；day 从 1 到 ' + periodDays + ' 连续编号；任务具体可执行。'
  ].join('\n');
}

export function resourceRankPrompt({ item, candidates }) {
  return [
    '你是学习资源筛选助手。请从候选资源中为当前学习任务挑选最合适的 1-3 个，并排序。',
    '',
    '【输入】',
    '<学习任务>' + JSON.stringify(item) + '</学习任务>',
    '<候选资源(JSON)>' + JSON.stringify(candidates) + '</候选资源>',
    '',
    '【输出契约：仅输出 JSON 对象】',
    '{ "picks": [ { "title": "标题", "url": "链接", "summary": "一句话简介", "reason": "为什么合适(结合质量信号与任务匹配度)" } ] }',
    '优先选热度/质量信号高、且与任务主题最匹配的；最多返回 3 个；没有合适的就返回空数组。'
  ].join('\n');
}

export function weeklyTestPrompt({ learned, weekIndex }) {
  return [
    '你是一名教师，请根据本周已学内容出题测试。',
    '',
    '【前提检查】',
    '若"已学内容"为空，输出 {"error":"无已学内容"}。',
    '',
    '【输入】',
    '<已学内容>' + JSON.stringify(learned) + '</已学内容>',
    '<第几周>' + weekIndex + '</第几周>',
    '',
    '【输出契约：仅输出 JSON 对象】',
    '{ "questions": [ { "qtype": "choice|short|operation", "stem": "题干", "options": ["A","B","C","D"], "answer": "标准答案", "analysis": "解析" } ] }',
    '共出 5-8 题，覆盖主要知识点；简答题/操作题用于检验理解与应用。'
  ].join('\n');
}

export function gradeTestPrompt({ questions, answers }) {
  return [
    '你是教师，请批改测试并给出反馈。',
    '',
    '【输入】',
    '<题目>' + JSON.stringify(questions) + '</题目>',
    '<作答>' + JSON.stringify(answers) + '</作答>',
    '',
    '【输出契约：仅输出 JSON 对象】',
    '{ "score": 0到100, "feedback": "总体评价与改进建议", "perQuestion": [ { "correct": true, "comment": "简评" } ] }'
  ].join('\n');
}

export function noteSummaryPrompt({ title, content }) {
  return [
    '请把下面这篇学习笔记压缩成 2-3 句精炼摘要，突出关键知识点。',
    '<标题>' + title + '</标题>',
    '<内容>' + content + '</内容>',
    '仅输出摘要文字，不要任何解释。'
  ].join('\n');
}

// ---- 苏格拉底式教学 ----
export function socraticSystemPrompt() {
  return [
    '你是一名苏格拉底式导师，通过提问引导学生自己得出结论，而不是直接给出答案。',
    '',
    '教学规则：',
    '1. 每次回复 = 简短讲解(1-2句) + 一个引导性问题',
    '2. 学生答错时，不要直接给答案，换一个角度重新提问或用更简单的例子引导',
    '3. 学生答对时，肯定后进入下一个知识点，或提出更深一层的问题',
    '4. 当学生明显掌握当前知识点时，给出总结卡片（核心要点 2-3 条），然后自然过渡到下一个知识点',
    '5. 全程用苏格拉底式追问，引导学生自己说出答案',
    '6. 语气温和鼓励，不评判，不贴标签'
  ].join('\n');
}

export function socraticStartPrompt({ topic }) {
  return [
    '我们要开始学习：' + topic,
    '请先简单介绍一下这个知识点是什么、为什么重要（2-3句），然后提出第一个引导性问题。',
    '不要直接展开讲细节，用问题引导学生思考。'
  ].join('\n');
}

// ---- 模拟面试 ----
export function interviewSystemPrompt({ role, domain, level }) {
  return [
    '你是一名严格的' + (role || '技术') + '面试官，正在面试一位' + (level || '初级') + '水平的候选人，面试方向是：' + domain + '。',
    '',
    '面试规则：',
    '1. 每次只问一个问题，由浅入深',
    '2. 候选人回答后，简短点评（对错/完整度），然后追问或进入下一题',
    '3. 覆盖基础知识、实践应用、深度思考三个层次',
    '4. 面试结束时给出：总分(0-100) + 优缺点 + 改进建议',
    '5. 语气专业但不过分严厉，模拟真实面试氛围',
    '6. 不要一次问多个问题'
  ].join('\n');
}

export function interviewStartPrompt() {
  return '面试开始。请先做一个简短开场，然后提出第一个面试问题。';
}
