"""Render unmodified vector regions of US DOT Chart 17 for instruction."""
from pathlib import Path
import pymupdf as pdf
doc=pdf.open('work/dot17.pdf')
def region(page,name,coords,scale):
    rect=pdf.Rect([x/.7 for x in coords])
    doc[page].get_pixmap(matrix=pdf.Matrix(scale,scale),clip=rect).save('media/'+name+'.png')
for page,name in [(1,'labels'),(2,'placards')]:
    doc[page].get_pixmap(matrix=pdf.Matrix(2.3,2.3)).save('media/'+name+'.png')
region(0,'marks',(5,296,422,542),2.7)
for i,(x,y) in enumerate([(36.6,114),(209.7,115),(276.2,115.6),(343.55,127),(485.2,99.6),(119.25,304.4),(210.9,307.4),(324.8,280.6),(438.2,283)]):
    region(1,'label'+str(i+1),(x-26,y-26,x+26,y+26),4.8)
for key,x,y in [('explosive',40,108),('gas',217.2,108),('nonflammable',160,108.5),('flammable',291.5,105.7),('combustible',350.2,105.7),('solid',448.4,118),('wet',506.9,118),('oxidizer',39.7,281.8),('poison',154.7,281.7),('radioactive',271,253),('corrosive',335.4,254),('miscellaneous',405.4,253.4),('dangerous',490,253.3)]:
    region(2,key,(x-27.5,y-27.5,x+27.5,y+27.5),4.8)
region(0,'arrows',(23,330,87,367),4.5)
region(0,'limited',(25,482,135,529),4.5)
region(3,'number',(220,249,417,298),4.2)
