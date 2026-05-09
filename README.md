# 实习投递追踪

一个简洁的实习投递记录应用，帮助你追踪求职进度。

![首页](image.png)
![投递详情](image%20copy.png)
![简历编辑](image%20copy%202.png)

## 功能

- 添加/编辑/删除投递记录
- 状态标记和筛选（已投递、面试中、已拒绝、录用）
- 详细信息记录（公司名、岗位、投递日期、岗位链接、薪资、备注）
- 面试进度跟踪
- 简历创建与 PDF 导出

## 技术栈

- **后端**: Python 3.11+（标准库 HTTP 服务）
- **前端**: React + TypeScript + Vite
- **存储**: JSON 文件

## 快速开始

```bash
# 安装前端依赖并构建
cd frontend && npm install && npm run build

# 返回根目录启动后端
cd ..
pip install Pillow
python server.py
```

访问 http://localhost:8080
